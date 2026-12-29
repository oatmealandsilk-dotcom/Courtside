import http.server,os,sys
os.chdir(sys.argv[1])
class H(http.server.SimpleHTTPRequestHandler):
    def do_GET(s):
        p=s.path.split('?')[0]
        if not os.path.exists('.'+p): s.path='/index.html'
        super().do_GET()
    def log_message(s,*a): pass
http.server.ThreadingHTTPServer(('',int(sys.argv[2])),H).serve_forever()
