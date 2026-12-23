"""Collect public headlines, retaining publication times and source links."""
import concurrent.futures
import datetime
import email.utils
import json
from pathlib import Path
import re
import time
from urllib.parse import urlparse
import urllib.request
import xml.etree.ElementTree as ET

OUT = Path(__file__).resolve().parent.parent / 'data/news_topics.json'
FEEDS = [
    ('dunya', 'TRT Haber', 'https://www.trthaber.com/dunya_articles.rss'),
    ('dunya', 'NTV', 'https://www.ntv.com.tr/dunya.rss'),
    ('teknoloji', 'TRT Haber', 'https://www.trthaber.com/bilim_teknoloji_articles.rss'),
    ('teknoloji', 'NTV', 'https://www.ntv.com.tr/teknoloji.rss'),
    ('kultur', 'TRT Haber', 'https://www.trthaber.com/kultur_sanat_articles.rss'),
    ('spor', 'TRT Haber', 'https://www.trthaber.com/spor_articles.rss'),
    ('spor', 'Anadolu Ajansı', 'https://www.aa.com.tr/tr/rss/default?cat=spor'),
    ('gundem', 'TRT Haber', 'https://www.trthaber.com/gundem_articles.rss'),
    ('gundem', 'NTV', 'https://www.ntv.com.tr/turkiye.rss'),
    ('ekonomi', 'TRT Haber', 'https://www.trthaber.com/ekonomi_articles.rss'),
    ('ekonomi', 'Anadolu Ajansı', 'https://www.aa.com.tr/tr/rss/default?cat=ekonomi'),
    ('kultur', 'Anadolu Ajansı', 'https://www.aa.com.tr/tr/rss/default?cat=kultur'),
    ('teknoloji', 'Anadolu Ajansı', 'https://www.aa.com.tr/tr/rss/default?cat=bilim-teknoloji'),
    ('saglik', 'TRT Haber', 'https://www.trthaber.com/saglik_articles.rss'),
    ('saglik', 'NTV', 'https://www.ntv.com.tr/saglik.rss'),
    ('egitim', 'TRT Haber', 'https://www.trthaber.com/egitim_articles.rss'),
    ('gundem', 'Anadolu Ajansı', 'https://www.aa.com.tr/tr/rss/default?cat=guncel'),
    ('yasam', 'NTV', 'https://www.ntv.com.tr/yasam.rss'),
    ('yasam', 'TRT Haber', 'https://www.trthaber.com/yasam_articles.rss'),
]
# Busy topics must not push the quiet ones out: each keeps at most PER_TOPIC,
# and slow topics stay visible for longer.
PER_TOPIC = 14
SLOW = {'kultur', 'teknoloji', 'saglik', 'egitim'}


def max_age(topic):
    return 259200 if topic in SLOW else 86400


def parse(raw, feed, now):
    topic, source, origin = feed
    root = ET.fromstring(raw)
    rows = []
    for node in list(root.iter()):
        if node.tag.split('}')[-1] not in ('item', 'entry'):
            continue
        fields = {el.tag.split('}')[-1]: (el.get('href') or el.text or '').strip() for el in node}
        published = fields.get('pubDate') or fields.get('published') or fields.get('updated', '')
        try:
            dt = (email.utils.parsedate_to_datetime(published) if ',' in published
                  else datetime.datetime.fromisoformat(published.replace('Z', '+00:00')))
            if dt.tzinfo is None or not 0 <= now - dt.timestamp() < max_age(topic):
                continue
            link = fields.get('link', '')
            u = urlparse(link)
            if u.scheme != 'https' or u.netloc != urlparse(origin).netloc or len(u.path) < 5:
                continue
        except (ValueError, TypeError, OverflowError):
            continue
        title = re.sub(r'\s+', ' ', re.sub('<[^>]*>', '', fields.get('title', ''))).strip()
        if 10 <= len(title) <= 300 and len(link) <= 600:
            # Agencies file politics under the general feed; the path tells.
            section = 'siyaset' if re.search(r'/(politika|siyaset)/', u.path) else topic
            rows.append(dict(t=int(dt.timestamp()), topic=section, title=title, src=source, url=link))
    return sorted(rows, key=lambda r: -r['t'])[:10]


def collect(feed):
    try:
        req = urllib.request.Request(feed[2], headers={'User-Agent': 'Mozilla/5.0 (RSS reader)'})
        with urllib.request.urlopen(req, timeout=12) as r:
            return parse(r.read(2000000), feed, time.time())
    except (OSError, ValueError, ET.ParseError) as exc:
        print(feed[:2], type(exc).__name__)
        return []


def main():
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        groups = list(pool.map(collect, FEEDS))
    print('RSS', [len(x) for x in groups])
    if not any(groups):
        return
    existing = json.loads(OUT.read_text()).get('items', []) if OUT.exists() else []
    now = int(time.time())
    by_url = {r['url']: r for r in existing if 0 <= now - r['t'] < max_age(r['topic'])}
    for rows in groups:
        for row in rows:
            by_url[row['url']] = row
    items, seen = [], {}
    for row in sorted(by_url.values(), key=lambda x: -x['t']):
        seen[row['topic']] = seen.get(row['topic'], 0) + 1
        if seen[row['topic']] <= PER_TOPIC:
            items.append(row)
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(dict(asOf=now, items=items), ensure_ascii=False, indent=1)+'\n')


if __name__ == '__main__':
    main()
