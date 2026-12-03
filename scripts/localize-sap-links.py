"""Rewrite absolute sap.com page links in captured pages to local routes when
the page exists locally (content/manifest.json, or the global page a country
path falls back to). Media paths (/dam, /etc.clientlibs, /content, /bin) stay
on sap.com. Safe to re-run.

usage: python scripts/localize-sap-links.py
"""
import glob
import json
import re

manifest = json.load(open("content/manifest.json", encoding="utf8"))
REGIONS = {"mena", "mena-ar"}
LINK = re.compile(r'href="(?:https?:)?//www\.sap\.com(/[^"#?]*?)(?:\.html)?([?#][^"]*)?"')


def local_key(path):
    key = path.strip("/").removesuffix("/index") or "index"
    if key in manifest or f"{key}/index" in manifest:
        return key
    head, _, rest = key.partition("/")
    if head in REGIONS and rest and (rest in manifest or f"{rest}/index" in manifest):
        return key  # country path: the catch-all shows the global page
    return None


def fix(m):
    path, suffix = m.group(1), m.group(2) or ""
    if re.match(r"^/(dam|etc\.clientlibs|content|bin|is)/", path):
        return m.group(0)
    key = local_key(path)
    if key is None:
        return m.group(0)
    suffix = re.sub(r"[?&]url_id=[^&#]*", "", suffix).replace("?&", "?").rstrip("?")
    return f'href="/{"" if key == "index" else key}{suffix}"'


changed = 0
links = 0
for f in glob.glob("content/pages/**/*.html", recursive=True):
    text = open(f, encoding="utf8").read()
    out, n = LINK.subn(fix, text)
    if out != text:
        open(f, "w", encoding="utf8").write(out)
        changed += 1
        links += sum(1 for a, b in zip(LINK.findall(text), [0]) )
print("pages updated:", changed)
