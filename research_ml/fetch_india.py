"""NSE daily index candles (and India VIX) from a Hugging Face dataset that mirrors Upstox's historical candle API.

    python -I fetch_india.py --minute                all 1-minute shards (about 14 GB, resumable, verified)
    python -I fetch_india.py [--from 2007-01-01]     download (pinned revision, SHA-256 verified), write data/idx_hf/*.csv, validate

Validation compares every close with replay/indices_replay.json, which was built from the data behind the earlier results.
Third-party data: only the Parquet/CSV files are read, nothing from the repository is executed. No P/E in this source."""
import hashlib, http.client, json, os, shutil, sys, time, urllib.request
import numpy as np, pandas as pd

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
REPO = 'xxparthparekhxx/indian-stock-market-minute-data'
REV = '78b0166ece8a536b7e14788bcede475a3201338e'
RAW = os.path.join(ROOT, 'data', 'hf', 'upstox_nse')
OUT = os.path.join(ROOT, 'data', 'idx_hf')
UA = 'research-fetch/1.0'
START = '2012-01-01'                      # --from YYYY-MM-DD overrides (older rows cannot be validated against the replay file)
# Known source errors, found by validation. Nothing else is overwritten.
BAD_SERIES = {'nifty_commodities': ('2015-11-10', '2018-04-13')}     # a different series was returned for these dates
# our file name -> dataset symbol. The 24 names are the ones in replay/indices_replay.json.
SYMBOLS = {
    'nifty_50': 'NIFTY', 'nifty_next_50': 'NIFTYNXT50', 'nifty_100': 'NIFTY 100', 'nifty_200': 'NIFTY 200', 'nifty_500': 'NIFTY 500',
    'nifty_midcap_50': 'NIFTY MIDCAP 50', 'nifty_bank': 'BANKNIFTY', 'nifty_financial_services': 'FINNIFTY', 'nifty_auto': 'NIFTY AUTO',
    'nifty_commodities': 'NIFTY COMMODITIES', 'nifty_dividend_opportunities_50': 'NIFTY DIV OPPS 50', 'nifty_energy': 'NIFTY ENERGY',
    'nifty_fmcg': 'NIFTY FMCG', 'nifty_india_consumption': 'NIFTY CONSUMPTION', 'nifty_infrastructure': 'NIFTY INFRA',
    'nifty_it': 'NIFTY IT', 'nifty_media': 'NIFTY MEDIA', 'nifty_metal': 'NIFTY METAL', 'nifty_mnc': 'NIFTY MNC',
    'nifty_pharma': 'NIFTY PHARMA', 'nifty_pse': 'NIFTY PSE', 'nifty_psu_bank': 'NIFTY PSU BANK', 'nifty_realty': 'NIFTY REALTY',
    'nifty_services_sector': 'NIFTY SERV SECTOR', 'india_vix': 'INDIA VIX'}

def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=120)

def fetch_resumable(url, part, size, tries=8):
    """Large files: continue a partial download with a Range request, with backoff on network errors."""
    for k in range(tries):
        have = os.path.getsize(part) if os.path.exists(part) else 0
        if have > size:
            os.remove(part); have = 0
        if have == size:
            return
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA, **({'Range': 'bytes=%d-' % have} if have else {})})
            with urllib.request.urlopen(req, timeout=120) as r, open(part, 'ab' if have and r.status == 206 else 'wb') as f:
                for block in iter(lambda: r.read(1 << 20), b''):
                    f.write(block)
        except (OSError, http.client.HTTPException) as e:
            print('  retry %d after %s' % (k + 1, type(e).__name__), flush=True)
            time.sleep(min(60, 2 ** (k + 1)))
    if os.path.getsize(part) != size:
        raise SystemExit('download incomplete, rerun to resume: ' + part)

def download_minute():
    tree = json.load(get('https://huggingface.co/api/datasets/%s/tree/%s/minute' % (REPO, REV)))
    total = sum(x['size'] for x in tree)
    free = shutil.disk_usage(ROOT).free
    print('minute data: %d files, %.1f GB (free disk %.0f GB)' % (len(tree), total / 1e9, free / 1e9), flush=True)
    if free < total * 1.5:
        raise SystemExit('not enough free disk space')
    for x in sorted(tree, key=lambda x: x['path']):
        download(x['path'])
    print('minute data complete and verified')

def download(path):
    """Fetch one file of the pinned revision; Parquet is checked against the hash Hugging Face publishes for it."""
    dest = os.path.join(RAW, *path.split('/'))
    folder = path.rsplit('/', 1)[0] if '/' in path else ''
    tree = json.load(get('https://huggingface.co/api/datasets/%s/tree/%s/%s' % (REPO, REV, folder)))
    entry = next(x for x in tree if x['path'] == path)
    want = entry.get('lfs', {}).get('oid')
    def digest(p):
        h = hashlib.sha256()
        with open(p, 'rb') as f:
            for block in iter(lambda: f.read(1 << 20), b''):
                h.update(block)
        return h.hexdigest()
    if not os.path.exists(dest):
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        fetch_resumable('https://huggingface.co/datasets/%s/resolve/%s/%s' % (REPO, REV, path), dest + '.part', entry['size'])
        os.replace(dest + '.part', dest)
    if os.path.getsize(dest) != entry['size'] or (want and digest(dest) != want):
        raise SystemExit('size or hash mismatch, delete and rerun: ' + dest)
    print('verified %-32s %12d bytes%s' % (path, entry['size'], ' sha256 ok' if want else ''), flush=True)
    return dest

def convert(parquet):
    d = pd.read_parquet(parquet, filters=[('symbol', 'in', list(SYMBOLS.values()))])
    # daily bars are stamped 00:00 IST
    d['Date'] = d['timestamp'].dt.tz_convert('Asia/Kolkata').dt.strftime('%Y-%m-%d')
    os.makedirs(OUT, exist_ok=True)
    quality = {}
    for name, sym in SYMBOLS.items():
        g = d[(d['symbol'] == sym) & (d['Date'] >= START)].sort_values('Date')
        if not len(g):
            raise SystemExit('symbol missing from dataset: ' + sym)
        dup = int(g['Date'].duplicated().sum()); g = g.drop_duplicates('Date', keep='last')
        o, h, l, c = (g[x].astype('float64').round(2) for x in ('open', 'high', 'low', 'close'))
        day = pd.to_datetime(g['Date'])
        quality[name] = {'rows': len(g), 'first': g['Date'].iloc[0], 'last': g['Date'].iloc[-1], 'duplicate_dates': dup,
                         'non_positive_close': int((c <= 0).sum()), 'bad_ohlc': int(((h < np.maximum(o, c) - 0.011) | (l > np.minimum(o, c) + 0.011)).sum()),
                         'weekend_sessions': int((day.dt.day_of_week >= 5).sum()), 'largest_gap_days': int(day.diff().dt.days.max()),
                         'daily_moves_over_15pct': g['Date'][np.log(c.where(c > 0)).diff().abs() > np.log(1.15)].tolist()}
        pd.DataFrame({'Date': g['Date'], 'Open': o, 'High': h, 'Low': l, 'Close': c, 'Volume': g['volume'], 'P/E': np.nan}
                     ).to_csv(os.path.join(OUT, name + '.csv'), index=False)
    return quality

def validate():
    with open(os.path.join(ROOT, 'replay', 'indices_replay.json')) as f:
        rep = json.load(f)
    out = {}
    for sym in rep['syms']:
        a = pd.Series(rep['C'][sym], index=rep['dates'], dtype=float)
        a = a[a > 0]
        b = pd.read_csv(os.path.join(OUT, sym.lower() + '.csv'), index_col='Date')['Close']
        both = a.index.intersection(b.index)
        diff = (b[both] / a[both] - 1).abs()
        only_replay = a.index.difference(b.index); in_span = b.index[(b.index >= a.index[0]) & (b.index <= a.index[-1])]
        out[sym.lower()] = {'compared': len(both), 'only_in_replay': len(only_replay), 'only_in_dataset': len(in_span.difference(a.index)),
                            'median_diff': float(diff.median()), 'over_0.05pct': int((diff > 0.0005).sum()), 'over_1pct': int((diff > 0.01).sum()),
                            'max_diff': float(diff.max()), 'worst_dates': diff[diff > 0.0005].sort_values(ascending=False).head(5).round(5).to_dict()}
    return out

def repair():
    """Replace the known bad span and fill dates the dataset lacks, using replay closes (close only: O/H/L left blank).
    Bad dates older than the replay file are held at the last good close."""
    with open(os.path.join(ROOT, 'replay', 'indices_replay.json')) as f:
        rep = json.load(f)
    log = {}
    for sym in rep['syms']:
        name = sym.lower(); path = os.path.join(OUT, name + '.csv')
        d = pd.read_csv(path, index_col='Date')
        a = pd.Series(rep['C'][sym], index=rep['dates'], dtype=float); a = a[a > 0]
        missing = a.index.difference(d.index); missing = missing[missing >= d.index[0]]
        replaced, held = [], []
        if name in BAD_SERIES:
            lo, hi = BAD_SERIES[name]
            span = d.index[(d.index >= lo) & (d.index <= hi)]
            replaced = span.intersection(a.index); held = span.difference(a.index)       # bad, and no good value exists
            if len(held):
                good = d['Close'].copy(); good[span] = np.nan; good[replaced] = a[replaced]
                d.loc[held, 'Close'] = good.ffill()[held]; d.loc[held, ['Open', 'High', 'Low']] = np.nan
        for dates in (replaced, missing):
            for t in dates:
                d.loc[t, ['Open', 'High', 'Low', 'Close']] = [np.nan, np.nan, np.nan, a[t]]
        if len(replaced) or len(held) or len(missing):
            d.sort_index().to_csv(path)
            log[name] = {'replaced_from_replay': len(replaced), 'held_flat': len(held), 'filled_missing': len(missing)}
    return log

def main():
    global START, OUT
    if '--minute' in sys.argv:
        return download_minute()
    if '--from' in sys.argv:
        START = sys.argv[sys.argv.index('--from') + 1]; OUT = OUT + '_' + START[:4]
    paths = ['day/train-00000.parquet', 'symbols.csv', 'calendar.csv', 'adjustments.csv']
    files = [download(p) for p in paths]
    quality = convert(files[0]); check = validate()              # validate the source as delivered
    repairs = repair(); after = validate()
    for n, v in after.items():
        if v['over_1pct'] > 1 or v['only_in_replay'] > 1:
            raise SystemExit('still disagrees with the replay file after repair: %s %s' % (n, v))
    with open(os.path.join(OUT, '_quality.json'), 'w') as f:
        json.dump({'repo': REPO, 'revision': REV, 'start': START, 'quality': quality, 'vs_replay_as_delivered': check, 'repairs': repairs, 'vs_replay_after_repair': after}, f, indent=1)
    print('\n%-32s %5s %10s %10s %4s %6s %4s | %8s %7s %7s %8s %6s %6s' % (
        'index', 'rows', 'first', 'last', 'ohlc', 'gapday', 'wknd', 'compared', '>0.05%', '>1%', 'maxdiff', 'onlyR', 'onlyD'))
    for name, q in quality.items():
        v = check.get(name)
        print('%-32s %5d %10s %10s %4d %6d %4d | %s' % (name, q['rows'], q['first'], q['last'], q['bad_ohlc'], q['largest_gap_days'], q['weekend_sessions'],
              '%8d %7d %7d %7.3f%% %6d %6d' % (v['compared'], v['over_0.05pct'], v['over_1pct'], v['max_diff'] * 100, v['only_in_replay'], v['only_in_dataset']) if v else '(not in replay)'))
    big = {n: q['daily_moves_over_15pct'] for n, q in quality.items() if q['daily_moves_over_15pct'] and n != 'india_vix'}
    print('\ndaily index moves over 15%:', big or 'none')

if __name__ == '__main__':
    main()
