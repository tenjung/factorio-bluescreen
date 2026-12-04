#!/opt/homebrew/bin/python3
"""Serve generated map assets only, never the saves or render configuration."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import re
root = Path(os.environ.get('MAPSHOT_ROOT', '/Volumes/External2TB/factorio-mapshot'))
class Handler(SimpleHTTPRequestHandler):
    def send_response(self, code, message=None):
        self.response_status = code
        super().send_response(code, message)
    def list_directory(self, path):
        self.send_error(404)
    def end_headers(self):
        path = self.path.split('?', 1)[0]
        immutable = re.match(r'^/d-[0-9a-f]+/', path) or re.match(r'^/viewer-[0-9a-f]+\.js$', path)
        if self.response_status == 200 and immutable:
            self.send_header('Cache-Control', 'public, max-age=31536000, immutable')
            self.send_header('CDN-Cache-Control', 'public, max-age=31536000')
            self.send_header('Vercel-Cache-Tag', 'factorio-mapshot')
        else:
            self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        super().end_headers()
ThreadingHTTPServer(('127.0.0.1', 8088), partial(Handler, directory=str(root/'published'))).serve_forever()
