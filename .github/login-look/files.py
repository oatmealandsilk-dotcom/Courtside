"""Hands out this folder's files on port 8123, a part at a time when asked for a part, as an iPhone's video player does."""
import http.server, os, re
class H(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def do_HEAD(self): self.go(False)
    def do_GET(self): self.go(True)
    def go(self, body):
        p = os.path.join('/tmp/test', os.path.basename(self.path.split('?')[0]))
        if not os.path.isfile(p): self.send_response(404); self.send_header('Content-Length', '0'); self.end_headers(); return
        d = open(p, 'rb').read(); n = len(d); m = re.match(r'bytes=(\d+)-(\d*)', self.headers.get('Range') or ''); a, b = 0, n - 1
        if m: a = int(m[1]); b = min(int(m[2] or n - 1), n - 1)
        self.send_response(206 if m else 200); self.send_header('Content-Type', 'video/mp4' if p.endswith('mp4') else 'image/jpeg')
        self.send_header('Accept-Ranges', 'bytes'); self.send_header('Content-Length', str(b - a + 1))
        if m: self.send_header('Content-Range', f'bytes {a}-{b}/{n}')
        self.end_headers()
        if body:
            try: self.wfile.write(d[a:b + 1])
            except OSError: pass
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(('127.0.0.1', 8123), H).serve_forever()
