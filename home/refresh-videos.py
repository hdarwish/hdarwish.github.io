"""Put the newest videos and Shorts from the channel's public feed in home/videos.json.

The daily job runs it from the root of this repository. The feed lists the last
15 uploads and needs no key. The home page shows one video and three Shorts.
"""
import json
import re
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

FEED = "https://www.youtube.com/feeds/videos.xml?channel_id=UCvJyiK0jYhssCQEqQ5pEO1A"
OUT = Path(__file__).with_name("videos.json")
NS = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015"}
KEEP = {"video": 3, "short": 6}


def read_feed(xml):
    for entry in ET.fromstring(xml).findall("a:entry", NS):
        title = entry.findtext("a:title", namespaces=NS)
        short = "/shorts/" in entry.find("a:link", NS).get("href") or "#shorts" in title.lower()
        yield {
            "id": entry.findtext("yt:videoId", namespaces=NS),
            "date": entry.findtext("a:published", namespaces=NS)[:10],
            "title": re.sub(r"\s*#shorts\s*$", "", title, flags=re.I),
            "kind": "short" if short else "video",
        }


def merge(known, feed):
    # The last long video can be older than everything in the feed, so what is known stays.
    items = {v["id"]: v for v in [*known, *feed]}
    ordered = sorted(items.values(), key=lambda v: v["date"], reverse=True)
    return [v for kind in KEEP for v in [o for o in ordered if o["kind"] == kind][: KEEP[kind]]]


def main():
    known = json.loads(OUT.read_text(encoding="utf-8"))
    with urllib.request.urlopen(FEED, timeout=30) as reply:
        items = merge(known, read_feed(reply.read()))
    OUT.write_text(json.dumps(items, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len({v['id'] for v in items} - {v['id'] for v in known})} new, {len(items)} kept")


if __name__ == "__main__":
    main()
