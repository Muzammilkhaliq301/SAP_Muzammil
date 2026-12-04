#!/usr/bin/env python3
"""Standalone static server for the captured SAP Training clone (port 3001).

Serves public/captured/** directly and maps clean URLs to the captured HTML
pages (the same mapping as the Next.js rewrites), without depending on the
Next.js dev server. Requests for app pages (login, home, etc.) are proxied to
the Next.js dev server on :3000 when it is running.
"""

import http.server
import os
import urllib.request
import urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC = os.path.join(ROOT, "public")
PAGES = os.path.join(PUBLIC, "captured", "training", "pages")
APP_UPSTREAM = "http://localhost:3000"
PORT = 3001

CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css",
    ".js": "application/javascript",
    ".json": "application/json",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".eot": "application/vnd.ms-fontobject",
    ".mp4": "video/mp4",
    ".csv": "text/csv",
    ".xml": "application/xml",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}


def content_type(path):
    return CONTENT_TYPES.get(os.path.splitext(path)[1].lower(), "application/octet-stream")


class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        pass

    def _send_file(self, fs_path):
        try:
            with open(fs_path, "rb") as f:
                data = f.read()
        except OSError:
            self._proxy()
            return
        self.send_response(200)
        self.send_header("Content-Type", content_type(fs_path))
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _resolve(self, url_path):
        path = url_path.split("?")[0].split("#")[0]
        path = urllib.request.unquote(path).strip("/")
        if not path:
            return None
        # Direct file under public/ (assets, captured files)
        direct = os.path.normpath(os.path.join(PUBLIC, path))
        if direct.startswith(PUBLIC) and os.path.isfile(direct):
            return direct
        # Captured page: <path>.html
        page = os.path.normpath(os.path.join(PAGES, path + ".html"))
        if page.startswith(PAGES) and os.path.isfile(page):
            return page
        return None

    def _proxy(self):
        url = APP_UPSTREAM + self.path
        try:
            req = urllib.request.Request(url, headers={"Accept": self.headers.get("Accept", "*/*")})
            with urllib.request.urlopen(req, timeout=15) as res:
                data = res.read()
                self.send_response(res.status)
                ct = res.headers.get("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Type", ct)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
        except urllib.error.HTTPError as e:
            data = e.read()
            self.send_response(e.code)
            self.send_header("Content-Type", e.headers.get("Content-Type", "text/html; charset=utf-8") if e.headers else "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        except Exception:
            body = b"<h1>App server unavailable</h1><p>The Next.js dev server on :3000 is not running. Training pages still work; app pages (login, home) need it.</p>"
            self.send_response(503)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

    def do_GET(self):
        fs_path = self._resolve(self.path)
        if fs_path:
            self._send_file(fs_path)
        else:
            self._proxy()

    def do_HEAD(self):
        fs_path = self._resolve(self.path)
        if fs_path:
            self.send_response(200)
            self.send_header("Content-Type", content_type(fs_path))
            self.end_headers()
        else:
            self._proxy()

    def do_POST(self):
        self._proxy()


if __name__ == "__main__":
    server = http.server.ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    print(f"Training clone static server on http://localhost:{PORT}")
    server.serve_forever()
