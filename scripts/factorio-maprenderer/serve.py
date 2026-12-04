#!/opt/homebrew/bin/python3
"""Serve the published map only; never expose saves, source or credentials."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re

root = Path('/Volumes/External2TB/factorio-maprenderer/published')
class Handler(SimpleHTTPRequestHandler):
    def list_directory(self, path):
        self.send_error(404)
    def log_message(self, *args):
        pass
    def send_response(self, code, message=None):
        self.status = code
        super().send_response(code, message)
    def end_headers(self):
        immutable = re.match(r'^/d-[0-9a-f]{32}/', self.path)
        self.send_header('Cache-Control', 'public, max-age=31536000, immutable' if self.status == 200 and immutable else 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        super().end_headers()
ThreadingHTTPServer(('127.0.0.1', 8090), partial(Handler, directory=str(root))).serve_forever()
