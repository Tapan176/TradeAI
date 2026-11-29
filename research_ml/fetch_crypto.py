"""Download BTC/ETH hourly spot candles, perpetual funding rate and open interest into data/crypto/ (gitignored).

Source: Binance's public bulk archive data.binance.vision (no key), plus the public futures REST endpoint for funding newer than the
last monthly file. Resumable (raw files are cached and never re-downloaded), rate limited, monthly files verified by SHA-256.
All timestamps written are UTC.

    python fetch_crypto.py              download what is missing, rebuild the CSVs, print the quality report
    python fetch_crypto.py --offline    rebuild CSVs and report from the cache only
"""
import argparse, datetime as dt, hashlib, io, json, os, re, sys, threading, time, zipfile
import urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np, pandas as pd

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'crypto')
RAW = os.path.join(ROOT, 'raw')
ARCHIVE = 'https://data.binance.vision/'
LISTING = 'https://s3-ap-northeast-1.amazonaws.com/data.binance.vision'
FUNDING_API = 'https://fapi.binance.com/fapi/v1/fundingRate'
SYMBOLS = ('BTCUSDT', 'ETHUSDT')
UA = 'research-fetch/1.0'
MIN_GAP = 0.12                      # seconds between request starts, shared by all threads (about 8 requests/s)
HOUR_MS = 3600000

_lock = threading.Lock()
_next = [0.0]

def http(url, tries=5):
    """GET with a shared rate limit and backoff. Returns None on 404. Stops the run on 403/418 (we are being refused)."""
    for k in range(tries):
        with _lock:
            wait = _next[0] - time.monotonic()
            if wait > 0:
                time.sleep(wait)
            _next[0] = time.monotonic() + MIN_GAP
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            if e.code in (403, 418, 451):
                raise SystemExit('HTTP %d for %s: the source is refusing us, stopping.' % (e.code, url))
            if k == tries - 1:
                raise
            retry = e.headers.get('Retry-After')
            time.sleep(float(retry) if retry and retry.isdigit() else 2 ** (k + 1))
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if k == tries - 1:
                raise
            time.sleep(2 ** (k + 1))

def list_keys(prefix):
    keys, marker = [], ''
    while True:
        q = urllib.parse.urlencode({'prefix': prefix, 'marker': marker})
        x = http(LISTING + '?' + q).decode()
        page = re.findall(r'<Key>([^<]+)</Key>', x)
        keys += page
        if '<IsTruncated>true</IsTruncated>' not in x or not page:
            return [k for k in keys if k.endswith('.zip')]
        marker = page[-1]

def zip_ok(blob):
    try:
        with zipfile.ZipFile(io.BytesIO(blob)) as z:
            return z.testzip() is None and len(z.namelist()) == 1
    except zipfile.BadZipFile:
        return False

def fetch(key, checksum):
    """Download one archive file into the cache. Returns 'cached', 'new' or an error string."""
    path = os.path.join(RAW, *key.split('/'))
    if os.path.exists(path):
        return 'cached'
    blob = http(ARCHIVE + key)
    if blob is None:
        return 'missing: ' + key
    if not zip_ok(blob):
        return 'corrupt zip: ' + key
    if checksum:
        want = http(ARCHIVE + key + '.CHECKSUM')
        if want is None:
            return 'no checksum published: ' + key
        if want.split()[0].decode() != hashlib.sha256(blob).hexdigest():
            return 'checksum mismatch: ' + key
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + '.part', 'wb') as f:
        f.write(blob)
    os.replace(path + '.part', path)          # a file in the cache is always complete
    return 'new'

def wanted(sym):
    """Archive keys per dataset: monthly files, then daily files for days after the last monthly one."""
    out = {}
    mk = list_keys('data/spot/monthly/klines/%s/1h/' % sym)
    last = max(re.search(r'(\d{4}-\d{2})\.zip$', k).group(1) for k in mk)
    dk = list_keys('data/spot/daily/klines/%s/1h/' % sym)
    out['klines'] = mk + [k for k in dk if re.search(r'(\d{4}-\d{2})-\d{2}\.zip$', k).group(1) > last]
    out['funding'] = list_keys('data/futures/um/monthly/fundingRate/%s/' % sym)
    out['metrics'] = list_keys('data/futures/um/daily/metrics/%s/' % sym)
    return out

def download():
    errors = []
    for sym in SYMBOLS:
        for kind, keys in wanted(sym).items():
            print('%s %-8s %5d files listed' % (sym, kind, len(keys)), flush=True)
            with ThreadPoolExecutor(4) as ex:
                res = list(ex.map(lambda k: fetch(k, kind != 'metrics'), keys))
            bad = [r for r in res if r not in ('cached', 'new')]
            print('    new %d, cached %d, failed %d' % (res.count('new'), res.count('cached'), len(bad)), flush=True)
            errors += bad
        funding_tail(sym)
    return errors

def funding_tail(sym):
    """Funding published after the last monthly archive, from the public REST API."""
    have = read_funding_zips(sym)
    start = int(have['ms'].max()) + 1 if len(have) else 1568000000000
    rows = []
    while True:
        blob = http(FUNDING_API + '?' + urllib.parse.urlencode({'symbol': sym, 'startTime': start, 'limit': 1000}))
        page = json.loads(blob)
        if not page:
            break
        rows += [(int(r['fundingTime']), float(r['fundingRate'])) for r in page]
        if len(page) < 1000:
            break
        start = rows[-1][0] + 1
        time.sleep(1)
    os.makedirs(RAW, exist_ok=True)
    pd.DataFrame(rows, columns=['ms', 'rate']).to_csv(os.path.join(RAW, sym + '_funding_tail.csv'), index=False)
    print('    funding rows from API after last archive month: %d' % len(rows))

def zips(prefix):
    d = os.path.join(RAW, *prefix.split('/'))
    return [os.path.join(d, f) for f in sorted(os.listdir(d)) if f.endswith('.zip')] if os.path.isdir(d) else []

def read_zip_csv(path):
    with zipfile.ZipFile(path) as z:
        raw = z.read(z.namelist()[0])
    header = None if raw[:1].isdigit() else 0          # some archive files have a header row, some do not
    return pd.read_csv(io.BytesIO(raw), header=header)

def to_ms(s):
    """Spot files switched from millisecond to microsecond timestamps in 2025."""
    s = s.astype('int64')
    return s.where(s < 10 ** 14, s // 1000)

def read_klines(sym):
    parts = []
    for p in zips('data/spot/monthly/klines/%s/1h' % sym) + zips('data/spot/daily/klines/%s/1h' % sym):
        d = read_zip_csv(p).iloc[:, :11]
        d.columns = ['ms', 'open', 'high', 'low', 'close', 'volume', 'close_ms', 'quote_volume', 'trades', 'taker_base', 'taker_quote']
        d['ms'] = to_ms(d['ms'])
        parts.append(d[['ms', 'open', 'high', 'low', 'close', 'volume', 'quote_volume', 'trades', 'taker_base']])
    return pd.concat(parts, ignore_index=True)

def read_funding_zips(sym):
    parts = []
    for p in zips('data/futures/um/monthly/fundingRate/%s' % sym):
        d = read_zip_csv(p)
        parts.append(pd.DataFrame({'ms': to_ms(d.iloc[:, 0]), 'rate': d.iloc[:, -1].astype(float)}))
    return pd.concat(parts, ignore_index=True) if parts else pd.DataFrame(columns=['ms', 'rate'])

def read_funding(sym):
    parts = [read_funding_zips(sym)]
    tail = os.path.join(RAW, sym + '_funding_tail.csv')
    if os.path.exists(tail):
        t = pd.read_csv(tail)
        if len(t):
            parts.append(t)
    return pd.concat(parts, ignore_index=True)

def read_metrics(sym):
    parts = []
    for p in zips('data/futures/um/daily/metrics/%s' % sym):
        d = read_zip_csv(p)
        parts.append(d[['create_time', 'sum_open_interest', 'sum_open_interest_value']])
    d = pd.concat(parts, ignore_index=True)
    t = pd.to_datetime(d['create_time'], utc=True, format='mixed')
    d['ms'] = (t - pd.Timestamp('1970-01-01', tz='UTC')) // pd.Timedelta(milliseconds=1)
    return d.rename(columns={'sum_open_interest': 'oi', 'sum_open_interest_value': 'oi_value'})[['ms', 'oi', 'oi_value']]

def dedupe(d):
    """Drop repeated timestamps, and say how many of them disagreed with each other."""
    d = d.sort_values('ms', kind='stable')
    exact = int(d.duplicated().sum())
    d = d.drop_duplicates()
    conflicting = int(d['ms'].duplicated().sum())
    return d.drop_duplicates('ms', keep='last').reset_index(drop=True), exact, conflicting

def utc(ms):
    return pd.to_datetime(ms, unit='ms', utc=True)

def gaps(ms, step_ms, tolerance_ms=0):
    a = ms.to_numpy(); d = np.diff(a)
    i = np.where(d > step_ms + tolerance_ms)[0]
    return sorted(({'after': str(utc(a[k])), 'before': str(utc(a[k + 1])), 'missing': int(round(d[k] / step_ms)) - 1} for k in i), key=lambda g: -g['missing'])

def save(d, name):
    out = d.copy()
    out.insert(0, 'time_utc', utc(out.pop('ms')).dt.strftime('%Y-%m-%dT%H:%M:%S.%f').str[:-3] + 'Z')
    path = os.path.join(ROOT, name)
    out.to_csv(path + '.part', index=False)
    os.replace(path + '.part', path)

def base_report(d, exact, conflicting, step_ms, tolerance_ms=0):
    g = gaps(d['ms'], step_ms, tolerance_ms)
    return {'rows': len(d), 'first': str(utc(d['ms'].iloc[0])), 'last': str(utc(d['ms'].iloc[-1])), 'exact_duplicates_removed': exact,
            'conflicting_duplicates': conflicting, 'monotonic': bool(d['ms'].is_monotonic_increasing),
            'gaps': len(g), 'missing_periods': int(sum(x['missing'] for x in g)), 'largest_gaps': g[:5]}

def build():
    rep = {}
    for sym in SYMBOLS:
        k, ex, cf = dedupe(read_klines(sym))
        r = base_report(k, ex, cf, HOUR_MS)
        o, h, l, c = (k[x] for x in ('open', 'high', 'low', 'close'))
        r['not_on_utc_hour'] = int((k['ms'] % HOUR_MS != 0).sum())
        r['bad_ohlc'] = int(((h < np.maximum(o, c)) | (l > np.minimum(o, c)) | (l <= 0)).sum())
        r['zero_volume_bars'] = int((k['volume'] <= 0).sum())
        r['hourly_moves_over_15pct'] = int((np.log(c).diff().abs() > np.log(1.15)).sum())
        save(k, sym + '_1h.csv'); rep[sym + '_klines'] = r

        f, ex, cf = dedupe(read_funding(sym))
        r = base_report(f, ex, cf, 8 * HOUR_MS, 60000)
        r['interval_hours_seen'] = {str(int(a)): int(b) for a, b in (f['ms'].diff() / HOUR_MS).round().value_counts().items()}
        r['abs_rate_max'] = float(f['rate'].abs().max())
        save(f, sym + '_funding.csv'); rep[sym + '_funding'] = r

        m, ex, cf = dedupe(read_metrics(sym))
        r = base_report(m, ex, cf, 300000, 60000)
        r['off_5min_grid'] = int((m['ms'] % 300000 != 0).sum())
        r['zero_or_null_oi'] = int((~(m['oi'] > 0)).sum())
        save(m, sym + '_oi_5m.csv'); rep[sym + '_open_interest'] = r
    with open(os.path.join(ROOT, 'quality_report.json'), 'w') as fh:
        json.dump({'built_utc': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'), 'datasets': rep}, fh, indent=1)
    return rep

def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--offline', action='store_true', help='use cached files only')
    a = ap.parse_args()
    errors = [] if a.offline else download()
    rep = build()
    for name, r in rep.items():
        print('\n== ' + name)
        for key, v in r.items():
            if key != 'largest_gaps':
                print('   %-26s %s' % (key, v))
        for g in r['largest_gaps'][:3]:
            print('   gap %s -> %s (%d missing)' % (g['after'], g['before'], g['missing']))
    if errors:
        print('\n%d files FAILED (rerun to retry):' % len(errors)); print('\n'.join(errors[:20]))
        sys.exit(1)

if __name__ == '__main__':
    main()
