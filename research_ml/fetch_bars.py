"""1-minute candles for the interval studies -> data/m1/<name>.bin, little-endian float64 rows [t, open, high, low, close, volume]
(t = bar open, Unix seconds). Every longer interval is rolled up from these.

    python -I fetch_bars.py

India: from the 1-minute Parquet shards (run `fetch_india.py --minute` first), regular session only.
Crypto: Binance public archive (about 1 GB of zips, resumable, SHA-256 verified)."""
import os, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np, pandas as pd
import pyarrow.dataset as ds

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import fetch_crypto as fc

ROOT = os.path.join(HERE, '..')
MIN = os.path.join(ROOT, 'data', 'hf', 'upstox_nse', 'minute')
OUT = os.path.join(ROOT, 'data', 'm1')
INDIA = {'NIFTY': '^NSEI', 'BANKNIFTY': '^NSEBANK', 'RELIANCE': 'RELIANCE.NS', 'HDFCBANK': 'HDFCBANK.NS', 'ICICIBANK': 'ICICIBANK.NS',
         'TCS': 'TCS.NS', 'INFY': 'INFY.NS', 'SBIN': 'SBIN.NS'}
CRYPTO = ('BTC', 'ETH', 'SOL', 'XRP', 'DOGE', 'ADA', 'AVAX', 'LINK')
START = '2022-01'

def write(name, a):
    os.makedirs(OUT, exist_ok=True)
    assert np.all(np.diff(a[:, 0]) > 0), name + ': timestamps not strictly increasing'
    bad = int(((a[:, 2] < np.maximum(a[:, 1], a[:, 4]) - 0.011) | (a[:, 3] > np.minimum(a[:, 1], a[:, 4]) + 0.011) | (a[:, 3] <= 0)).sum())
    path = os.path.join(OUT, name + '.bin')
    a.astype('<f8').tofile(path + '.part'); os.replace(path + '.part', path)
    gaps = int((np.diff(a[:, 0]) > 60).sum())
    print('%-14s %8d bars  %s -> %s  gaps %5d  bad OHLC %d' % (name, len(a), pd.to_datetime(a[0, 0], unit='s'), pd.to_datetime(a[-1, 0], unit='s'), gaps, bad), flush=True)

def india():
    table = ds.dataset(MIN, format='parquet').to_table(filter=ds.field('symbol').isin(list(INDIA)),
                                                       columns=['symbol', 'timestamp', 'open', 'high', 'low', 'close', 'volume'])
    d = table.to_pandas()
    d['t'] = (d.timestamp - pd.Timestamp('1970-01-01', tz='UTC')) // pd.Timedelta(seconds=1)
    mins = ((d.t + 19800) % 86400) // 60
    d = d[(mins >= 555) & (mins < 930)]
    for sym, name in INDIA.items():
        g = d[d.symbol == sym].sort_values('t')
        dup = int(g.t.duplicated().sum()); g = g.drop_duplicates('t')
        if dup:
            print('  %s: %d duplicate minutes dropped' % (sym, dup))
        a = g[['t', 'open', 'high', 'low', 'close', 'volume']].to_numpy('float64')
        a[:, 1:5] = a[:, 1:5].round(2)
        write(name, a)

def crypto():
    for s in CRYPTO:
        sym = s + 'USDT'
        monthly = [k for k in fc.list_keys('data/spot/monthly/klines/%s/1m/' % sym) if k[-11:-4] >= START]
        last = max(k[-11:-4] for k in monthly)
        daily = [k for k in fc.list_keys('data/spot/daily/klines/%s/1m/' % sym) if k[-14:-7] > last]
        keys = monthly + daily
        with ThreadPoolExecutor(4) as ex:
            bad = [r for r in ex.map(lambda k: fc.fetch(k, True), keys) if r not in ('cached', 'new')]
        if bad:
            raise SystemExit('download failed (rerun to resume): %s' % bad[:3])
        parts = []
        for k in keys:
            x = fc.read_zip_csv(os.path.join(fc.RAW, *k.split('/'))).iloc[:, :6]
            x.columns = list('thlcvz')[:6]
            x.columns = ['ms', 'o', 'h', 'l', 'c', 'v']; x['ms'] = fc.to_ms(x.ms); parts.append(x)
        d = pd.concat(parts).drop_duplicates('ms').sort_values('ms')
        d = d[d.ms % 60000 == 0]
        a = d[['ms', 'o', 'h', 'l', 'c', 'v']].to_numpy('float64'); a[:, 0] //= 1000
        write(s + '-USD', a)

if __name__ == '__main__':
    india()
    crypto()
