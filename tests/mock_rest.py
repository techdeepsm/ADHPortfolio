"""Tiny PostgREST stand-in backed by the local test Postgres (tests only)."""
import json, subprocess, sys, urllib.parse
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
PSQL = ["psql", "-h", "/tmp/pgt", "-p", "54329", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-qtA"]
LOG = open(sys.argv[2], "a")
def sql(q):
    r = subprocess.run(PSQL + ["-c", q], capture_output=True, text=True)
    return r.returncode, (r.stderr or r.stdout).strip()
def lit(s): return "'" + str(s).replace("'", "''") + "'"
class H(BaseHTTPRequestHandler):
    def reply(self, code, body=""):
        self.send_response(code); self.end_headers(); self.wfile.write(body.encode())
    def do_POST(self):
        u = urllib.parse.urlparse(self.path); table = u.path.split("/")[-1]
        conf = urllib.parse.parse_qs(u.query)["on_conflict"][0]
        rows = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        cols = sorted({k for r in rows for k in r})
        ign = "ignore-duplicates" in (self.headers.get("Prefer") or "")
        upd = "do nothing" if ign else "do update set " + ", ".join("%s = excluded.%s" % (c, c) for c in cols if c not in conf.split(","))
        q = ("insert into public.%s (%s) select %s from json_populate_recordset(null::public.%s, %s::json) on conflict (%s) %s"
             % (table, ",".join(cols), ",".join(cols), table, lit(json.dumps(rows)), conf, upd))
        code, out = sql(q); LOG.write(json.dumps({"m": "POST", "t": table, "n": len(rows), "err": out if code else None}) + "\n"); LOG.flush()
        self.reply(201 if code == 0 else 400, out)
    def do_GET(self):
        u = urllib.parse.urlparse(self.path); table = u.path.split("/")[-1]
        conds, sel, lim = ["true"], "*", ""
        for k, v in urllib.parse.parse_qsl(u.query):
            if k == "select": sel = v
            elif k == "limit": lim = " limit %d" % int(v)
            elif v.startswith("gte."): conds.append("%s >= %s" % (k, lit(v[4:])))
            elif v.startswith("eq."): conds.append("%s = %s" % (k, lit(v[3:])))
        code, out = sql("select coalesce(json_agg(t), '[]') from (select %s from public.%s where %s%s) t" % (sel, table, " and ".join(conds), lim))
        LOG.write(json.dumps({"m": "GET", "t": table, "err": out if code else None}) + "\n"); LOG.flush()
        self.reply(200 if code == 0 else 400, out)
    def do_DELETE(self):
        u = urllib.parse.urlparse(self.path); table = u.path.split("/")[-1]
        conds = []
        for k, v in urllib.parse.parse_qsl(u.query):
            if v.startswith("eq."): conds.append("%s = %s" % (k, lit(v[3:])))
            elif v.startswith("like."): conds.append("%s like %s" % (k, lit(v[5:].replace("*", "%"))))
            elif v.startswith("not.in.("): conds.append("%s not in (%s)" % (k, v[8:-1]))
            elif v.startswith("in.("): conds.append("%s in (%s)" % (k, v[4:-1]))
        code, out = sql("delete from public.%s where %s" % (table, " and ".join(conds)))
        LOG.write(json.dumps({"m": "DELETE", "t": table, "err": out if code else None}) + "\n"); LOG.flush()
        self.reply(204 if code == 0 else 400, out)
    def log_message(self, *a): pass
ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), H).serve_forever()
