"""Repair captured sap.com (EDS, `hlx-main`) pages whose page sections are
nested at the wrong depth.

On the live site every `<div class="section ...">` is a direct child of the
main element, except sections inside a fragment, whose parent is
`div.fragment-wrapper`. Some captures lost closing tags, so later sections
ended up inside earlier ones. For every section start this script removes
the run of `</div>` tags directly in front of it and writes exactly as many
as are needed to put the section at its correct depth. For markup that is
already correct this reproduces the same tags, so it is safe to re-run.

usage: python scripts/fix-section-nesting.py [content/pages/...html ...]
       (no arguments: every page under content/pages)
"""
import glob
import re
import sys
from html.parser import HTMLParser

VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr", "param"}
SECTION = re.compile(r'((?:</div>)*)(<div class="section[\s"])')


class Stack(HTMLParser):
    """Open elements (tag, classes) at the end of the fed text."""

    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.stack = []

    def handle_starttag(self, tag, attrs):
        if tag in VOID:
            return
        classes = (dict(attrs).get("class") or "").split()
        if tag == "div" and classes[:1] == ["section"]:
            # Remember that the enclosing fragment wrapper already holds a section.
            for t, c in reversed(self.stack):
                if "fragment-wrapper" in c:
                    c.append("__has-section")
                    break
        self.stack.append((tag, classes))

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                del self.stack[i:]
                return


def open_elements(text):
    p = Stack()
    p.feed(text)
    return p.stack


def fix(text):
    changed = 0
    pos = 0
    while True:
        m = SECTION.search(text, pos)
        if not m:
            break
        start = m.start(1)
        stack = open_elements(text[:start])
        main = next((i for i, (t, c) in enumerate(stack) if t == "div" and "hlx-main" in c), None)
        if main is None or any(t == "template" for t, _ in stack[main:]):
            pos = m.end()
            continue
        target = main + 1  # section directly inside main...
        for i in range(len(stack) - 1, main, -1):
            if "fragment-wrapper" in stack[i][1]:
                # ...or as the (single) section of the innermost fragment wrapper
                if "__has-section" not in stack[i][1]:
                    target = i + 1
                break
        need = max(0, len(stack) - target)
        old = m.group(1)
        new = "</div>" * need
        if old != new:
            text = text[:start] + new + text[m.start(2):]
            changed += 1
        pos = start + len(new) + len(m.group(2))
    return text, changed


files = sys.argv[1:] or glob.glob("content/pages/**/*.html", recursive=True)
fixed = 0
for f in files:
    text = open(f, encoding="utf8").read()
    if "hlx-main" not in text:
        continue
    out, changed = fix(text)
    if changed:
        open(f, "w", encoding="utf8").write(out)
        fixed += 1
        print(f.replace("\\", "/"), "sections corrected:", changed)
print("pages fixed:", fixed)
