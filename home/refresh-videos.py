"""Add new videos and Shorts to home/videos.json from the channel's public feed.

Run it from the daily job. The feed lists the last 15 uploads and needs no key.
"""
import json
import re
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

FEED = "https://www.youtube.com/feeds/videos.xml?channel_id=UCvJyiK0jYhssCQEqQ5pEO1A"
OUT = Path(__file__).with_name("videos.json")
NS = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015"}


def main():
    items = json.loads(OUT.read_text(encoding="utf-8"))
    known = {v["id"] for v in items}
    with urllib.request.urlopen(FEED, timeout=30) as reply:
        entries = ET.fromstring(reply.read()).findall("a:entry", NS)
    new = []
    for entry in entries:
        video = entry.findtext("yt:videoId", namespaces=NS)
        if video in known:
            continue
        link = entry.find("a:link", NS).get("href")
        title = entry.findtext("a:title", namespaces=NS)
        short = "/shorts/" in link or "#shorts" in title.lower()
        new.append({
            "id": video,
            "date": entry.findtext("a:published", namespaces=NS)[:10],
            "title": re.sub(r"\s*#shorts\s*$", "", title, flags=re.I),
            "kind": "short" if short else "video",
        })
    items = sorted(new + items, key=lambda v: v["date"], reverse=True)
    OUT.write_text(json.dumps(items, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(new)} new, {len(items)} in all")


if __name__ == "__main__":
    main()
