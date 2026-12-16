"""ADH Portfolio Hub collector (v0.2.0, 16 Dec 2026).

Runs on each VPS. READ-ONLY: it reads MT5 account data through the MetaTrader5 Python
package and reads the Aztec / Neuralith status files. It never sends, changes or closes an
order, never writes to any EA, panel, control or routing file, and never starts a terminal.
What it reads goes to the ADH Portfolio Hub database (Supabase) over HTTPS.

Usage (from this folder):
  python adh_collector.py --inspect      show terminals and status files found; sends nothing
  python adh_collector.py --dry-run      collect once, write what would be sent to outbox\\
  python adh_collector.py                run all the time (START_COLLECTOR.bat): live figures about
                                         every second while the app is open, trades within seconds
"""
import argparse
import datetime as dt
import glob
import json
import logging
import logging.handlers
import os
import re
import queue
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

VERSION = "0.2.0"
HERE = os.path.dirname(os.path.abspath(__file__))
UTC = dt.timezone.utc
log = logging.getLogger("adh")


# ----------------------------------------------------------------- config / state
DEFAULTS = {
    "vps_id": "vps1",
    "vps_name": None,
    "supabase_url": "",
    "service_key_file": "service_key.txt",       # or env ADH_SUPABASE_SERVICE_KEY
    "interval_seconds": 15,
    "snapshot_seconds": 300,
    "history_days_first_run": 120,
    "terminals": "auto",                          # "auto" = every running terminal64.exe, or a list of paths
    "assume_running": False,                      # tests only
    "default_server_gmt_offset_h": 2,
    "common_files_dir": None,                     # default %APPDATA%\MetaQuotes\Terminal\Common\Files
    "aztec_subdir": "Aztec",
    "neuralith_subdir": "NeuralithNT",
    "registries": [],                             # [{"system": "aztec", "path": "...\\strategies.json"}]
    "strategy_map_file": "strategies_map.json",
    "magic_ranges": {"aztec": [77000, 77999], "neuralith": [880000, 979999]},
    "max_payload_bytes": 32768,
    "live": True,                                 # keep one reader per terminal open and send live figures
    "live_seconds": 1,                            # how often account figures and positions are read
    "live_only_when_viewed": True,                # send live figures only while someone has the app open
    "viewer_window_seconds": 90,
    "viewer_check_seconds": 10,
    "live_keepalive_seconds": 10,                 # resend unchanged figures this often, so the app knows we are alive
    "terminal_scan_seconds": 30,
}


def load_config(path):
    cfg = dict(DEFAULTS)
    if os.path.exists(path):
        with open(path, "r", encoding="utf-8-sig") as f:
            cfg.update(json.load(f))
    if not cfg.get("common_files_dir"):
        cfg["common_files_dir"] = os.path.join(os.environ.get("APPDATA", ""), "MetaQuotes", "Terminal", "Common", "Files")
    return cfg


def load_key(cfg):
    k = os.environ.get("ADH_SUPABASE_SERVICE_KEY", "").strip()
    if k:
        return k
    p = cfg["service_key_file"]
    p = p if os.path.isabs(p) else os.path.join(HERE, p)
    if os.path.exists(p):
        with open(p, "r", encoding="utf-8-sig") as f:
            return f.read().strip()
    return ""


STATE_FILE = os.path.join(HERE, "state", "collector_state.json")


def load_state():
    try:
        with open(STATE_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {"accounts": {}}


def save_state(state):
    os.makedirs(os.path.dirname(STATE_FILE), exist_ok=True)
    tmp = STATE_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(state, f, indent=1)
    os.replace(tmp, STATE_FILE)


# ----------------------------------------------------------------- terminals
def running_terminals():
    """Paths of running terminal64.exe processes (Windows). Never starts anything."""
    if os.name != "nt":
        return []
    cmd = ["powershell", "-NoProfile", "-Command",
           "Get-Process terminal64 -ErrorAction SilentlyContinue | ForEach-Object { $_.Path }"]
    try:
        out = subprocess.run(cmd, capture_output=True, text=True, timeout=20).stdout
    except (OSError, subprocess.SubprocessError):
        return []
    return sorted({ln.strip() for ln in out.splitlines() if ln.strip()})


def terminals_to_read(cfg):
    running = running_terminals()
    if cfg["terminals"] == "auto":
        return running
    wanted = list(cfg["terminals"])
    if cfg.get("assume_running"):
        return wanted
    norm = {os.path.normcase(p) for p in running}
    return [p for p in wanted if os.path.normcase(p) in norm]


# ----------------------------------------------------------------- worker (one terminal, own process)
def worker(path, since_server, offset_hint, first_days=120):
    """Read one running terminal. Prints one JSON object. Read-only calls only."""
    import MetaTrader5 as mt5  # noqa: imported here so --inspect works without the package
    out = {"terminal_path": path, "ok": False}
    if not mt5.initialize(path=path, timeout=15000):
        out["error"] = "initialize failed: %s" % (mt5.last_error(),)
        print(json.dumps(out))
        return
    try:
        ai = mt5.account_info()
        ti = mt5.terminal_info()
        if ai is None:
            out["error"] = "no account (terminal not logged in?)"
            return
        out["account"] = {k: getattr(ai, k, None) for k in (
            "login", "server", "company", "name", "currency", "leverage", "balance", "equity",
            "margin", "margin_free", "profit", "trade_mode")}
        out["terminal"] = {"connected": bool(getattr(ti, "connected", False)),
                           "trade_allowed": bool(getattr(ti, "trade_allowed", False))}
        # Server clock: freshest tick among visible symbols vs real UTC
        newest = 0
        for s in (mt5.symbols_get() or []):
            if getattr(s, "visible", False):
                t = mt5.symbol_info_tick(s.name)
                if t is not None and t.time > newest:
                    newest = t.time
        out["server_offset_h"] = estimate_offset(newest, time.time(), offset_hint)
        off = out["server_offset_h"]
        now_server = int(time.time() + off * 3600)
        frm = int(since_server) if since_server else now_server - int(first_days) * 86400
        deals = mt5.history_deals_get(frm, now_server + 2 * 86400) or []
        out["deals"] = [{k: getattr(d, k, None) for k in (
            "ticket", "order", "position_id", "time", "time_msc", "type", "entry", "magic", "symbol",
            "volume", "price", "commission", "swap", "fee", "profit", "sl", "tp", "reason", "comment")}
            for d in deals]
        out["positions"] = [{k: getattr(p, k, None) for k in (
            "ticket", "time", "type", "magic", "symbol", "volume", "price_open", "price_current",
            "sl", "tp", "swap", "profit", "comment")} for p in (mt5.positions_get() or [])]
        out["ok"] = True
    finally:
        mt5.shutdown()
        print(json.dumps(out, default=str))


def estimate_offset(newest_tick_server, utc_now, hint):
    """Hours between server time and UTC, from a fresh tick; else the last known value."""
    if newest_tick_server:
        diff = newest_tick_server - utc_now
        h = round(diff / 1800.0) / 2.0          # half-hour steps
        lag = h * 3600 - diff                    # how old the tick is, seconds
        if -60 <= lag <= 900:
            return h
    return hint


def run_worker(path, since_server, offset_hint, first_days=120, timeout=60):
    cmd = [sys.executable, os.path.abspath(__file__), "--worker", path,
           "--since", str(since_server or 0), "--offset", str(offset_hint), "--days", str(first_days)]
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    except subprocess.TimeoutExpired:
        return {"terminal_path": path, "ok": False, "error": "timed out"}
    line = (r.stdout.strip().splitlines() or [""])[-1]
    try:
        return json.loads(line)
    except ValueError:
        return {"terminal_path": path, "ok": False, "error": (r.stderr or r.stdout)[-400:]}


POS_KEYS = ("ticket", "time", "type", "magic", "symbol", "volume", "price_open", "price_current",
            "sl", "tp", "swap", "profit", "comment")
ACC_KEYS = ("login", "server", "company", "name", "currency", "leverage", "balance", "equity",
            "margin", "margin_free", "profit", "trade_mode")
DEAL_KEYS = ("ticket", "order", "position_id", "time", "time_msc", "type", "entry", "magic", "symbol",
             "volume", "price", "commission", "swap", "fee", "profit", "sl", "tp", "reason", "comment")


def stream_worker(path, since_server, offset_hint, first_days, live_s, full_s):
    """Stay attached to one running terminal and print one JSON line per read. Read-only calls only.

    "live" lines (every live_s): account figures and open positions.
    "full" lines (every full_s, and at once when a position opens, closes or changes size): the same
    plus new deals and the server clock. Exits if the terminal goes away; the main process restarts it.
    """
    import MetaTrader5 as mt5

    def emit(o):
        sys.stdout.write(json.dumps(o, default=str) + "\n")
        sys.stdout.flush()

    if not mt5.initialize(path=path, timeout=15000):
        emit({"kind": "error", "terminal_path": path, "error": "initialize failed: %s" % (mt5.last_error(),)})
        return 3
    off, since, last_full, last_sig = offset_hint, since_server, 0.0, None
    try:
        while True:
            t0 = time.time()
            ai = mt5.account_info()
            if ai is None:
                emit({"kind": "error", "terminal_path": path, "error": "no account (terminal closed or logged out?)"})
                return 4
            ti = mt5.terminal_info()
            msg = {"terminal_path": path, "ok": True, "ts": t0,
                   "account": {k: getattr(ai, k, None) for k in ACC_KEYS},
                   "terminal": {"connected": bool(getattr(ti, "connected", False)),
                                "trade_allowed": bool(getattr(ti, "trade_allowed", False))},
                   "positions": [{k: getattr(p, k, None) for k in POS_KEYS} for p in (mt5.positions_get() or [])]}
            sig = sorted((p["ticket"], p["volume"]) for p in msg["positions"])
            if (last_sig is not None and sig != last_sig) or t0 - last_full >= full_s:
                newest = 0
                for s in (mt5.symbols_get() or []):
                    if getattr(s, "visible", False):
                        t = mt5.symbol_info_tick(s.name)
                        if t is not None and t.time > newest:
                            newest = t.time
                off = estimate_offset(newest, time.time(), off)
                now_server = int(time.time() + off * 3600)
                frm = int(since) if since else now_server - int(first_days) * 86400
                deals = mt5.history_deals_get(frm, now_server + 2 * 86400) or []
                msg["deals"] = [{k: getattr(d, k, None) for k in DEAL_KEYS} for d in deals]
                msg["server_offset_h"] = off
                msg["kind"] = "full"
                if msg["deals"]:
                    since = max(since or 0, max(d["time"] for d in msg["deals"]) - 3 * 86400)
                last_full = t0
            else:
                msg["kind"] = "live"
            emit(msg)
            last_sig = sig
            time.sleep(max(0.05, live_s - (time.time() - t0)))
    except (BrokenPipeError, OSError):
        return 0      # the main process went away
    finally:
        mt5.shutdown()


class Feed:
    """One stream_worker process and the lines it has printed."""

    def __init__(self, cfg, path, since, offset):
        self.path = path
        self.started = time.time()
        self.fulls = queue.Queue()
        self.live = None
        self.last_error = ""
        cmd = [sys.executable, os.path.abspath(__file__), "--stream", path, "--since", str(since or 0),
               "--offset", str(offset), "--days", str(cfg["history_days_first_run"]),
               "--live-seconds", str(cfg["live_seconds"]), "--full-seconds", str(cfg["interval_seconds"])]
        self.proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
                                     text=True, bufsize=1, encoding="utf-8", errors="replace")
        threading.Thread(target=self._read, daemon=True).start()

    def _read(self):
        for line in self.proc.stdout:
            try:
                m = json.loads(line)
            except ValueError:
                self.last_error = (self.last_error + line)[-400:]
                continue
            if m.get("kind") in ("live", "full"):
                self.live = m
            if m.get("kind") in ("full", "error"):
                self.fulls.put(m)

    def alive(self):
        return self.proc.poll() is None

    def stop(self):
        if self.alive():
            self.proc.terminate()
            try:
                self.proc.wait(5)
            except subprocess.TimeoutExpired:
                self.proc.kill()


# ----------------------------------------------------------------- status files (read-only)
HB_RE = re.compile(r"hb_(\d+)_(\d+)\.json$", re.I)


def read_text(path, limit):
    with open(path, "rb") as f:            # read-only
        raw = f.read(limit + 1)
    for enc in ("utf-8-sig", "utf-16", "latin-1"):
        try:
            return raw[:limit].decode(enc)
        except UnicodeDecodeError:
            continue
    return ""


def parse_status(text):
    text = text.strip().strip("\x00")
    try:
        v = json.loads(text)
        return v if isinstance(v, dict) else {"value": v}
    except ValueError:
        pass
    d = {}
    for part in re.split(r"[\r\n;]+", text):
        if "=" in part:
            k, _, v = part.partition("=")
            d[k.strip()[:64]] = v.strip()[:256]
        elif "," in part and part.count(",") == 1:
            k, _, v = part.partition(",")
            d[k.strip()[:64]] = v.strip()[:256]
    return d or {"text": text[:2000]}


def status_files(cfg):
    base = cfg["common_files_dir"]
    found = []
    az = os.path.join(base, cfg["aztec_subdir"])
    for p in glob.glob(os.path.join(az, "hb_*.json")):
        m = HB_RE.search(p)
        found.append(("aztec", p, m.group(1) if m else None, int(m.group(2)) if m else None))
    nt = os.path.join(base, cfg["neuralith_subdir"])
    for p in glob.glob(os.path.join(nt, "**", "*status*"), recursive=True):
        if os.path.isfile(p):
            login = None
            parts = os.path.normpath(p).split(os.sep)
            if "accounts" in parts:
                i = parts.index("accounts")
                if i + 1 < len(parts) and parts[i + 1].isdigit():
                    login = parts[i + 1]
            found.append(("neuralith", p, login, None))
    return found


def collect_heartbeats(cfg):
    rows = []
    for system, p, login, magic in status_files(cfg):
        try:
            mtime = os.path.getmtime(p)
            payload = parse_status(read_text(p, cfg["max_payload_bytes"]))
        except OSError as e:
            log.warning("cannot read %s: %s", p, e)
            continue
        rel = os.path.relpath(p, cfg["common_files_dir"]).replace("\\", "/")
        rows.append({
            "source": "%s:%s" % (system, rel), "system_id": system, "vps_id": cfg["vps_id"],
            "login": login, "magic": magic,
            "strategy_key": str(payload.get("key") or payload.get("strategy") or payload.get("name") or "")[:64] or None,
            "payload": payload,
            "file_time": dt.datetime.fromtimestamp(mtime, UTC).isoformat(),
            "seen_at": now_iso(),
        })
    return rows


# ----------------------------------------------------------------- strategies
def system_for_magic(cfg, magic):
    for sysid, (lo, hi) in cfg["magic_ranges"].items():
        if magic is not None and lo <= magic <= hi:
            return sysid
    return "other"


def load_strategy_rows(cfg):
    """Strategies from strategies_map.json and any configured registry files (read-only)."""
    rows = {}

    def add(system, key, name, magic, extra=None):
        if not key:
            return
        sid = "%s:%s" % (system, key)
        r = {"id": sid, "system_id": system, "key": str(key), "name": str(name or key),
             "magic": int(magic) if magic not in (None, "") else None}
        if extra:
            r.update(extra)
        rows[sid] = r

    mp = cfg["strategy_map_file"]
    mp = mp if os.path.isabs(mp) else os.path.join(HERE, mp)
    if os.path.exists(mp):
        with open(mp, "r", encoding="utf-8-sig") as f:
            for e in json.load(f):
                add(e["system"], e.get("key"), e.get("name"), e.get("magic"))
    for reg in cfg.get("registries", []):
        try:
            with open(reg["path"], "r", encoding="utf-8-sig") as f:
                data = json.load(f)
        except (OSError, ValueError) as e:
            log.warning("registry %s unreadable: %s", reg.get("path"), e)
            continue
        items = data.get("strategies", data) if isinstance(data, dict) else data
        if isinstance(items, dict):
            items = [dict(v, key=v.get("key", k)) if isinstance(v, dict) else {"key": k} for k, v in items.items()]
        for it in items or []:
            if isinstance(it, dict):
                key = it.get("key") or it.get("id") or it.get("name")
                add(reg["system"], key, it.get("name") or it.get("label") or key, it.get("magic"))
    return list(rows.values())


# ----------------------------------------------------------------- Supabase REST
class Supa:
    def __init__(self, url, key, dry_run=False):
        self.url = url.rstrip("/")
        self.key = key
        self.dry_run = dry_run
        self.outbox = os.path.join(HERE, "outbox")

    def _req(self, method, path, body=None, prefer=None):
        if self.dry_run:
            os.makedirs(self.outbox, exist_ok=True)
            with open(os.path.join(self.outbox, "requests.jsonl"), "a", encoding="utf-8") as f:
                f.write(json.dumps({"method": method, "path": path, "prefer": prefer, "body": body}, default=str) + "\n")
            return
        data = None if body is None else json.dumps(body, default=str).encode("utf-8")
        req = urllib.request.Request(self.url + path, data=data, method=method)
        req.add_header("apikey", self.key)
        req.add_header("Authorization", "Bearer " + self.key)
        req.add_header("Content-Type", "application/json")
        if prefer:
            req.add_header("Prefer", prefer)
        for attempt in range(3):
            try:
                with urllib.request.urlopen(req, timeout=30) as r:
                    raw = r.read()
                return json.loads(raw) if method == "GET" and raw else None
            except urllib.error.HTTPError as e:
                msg = e.read()[:300].decode("utf-8", "replace")
                if e.code < 500:
                    raise RuntimeError("%s %s -> %s %s" % (method, path.split("?")[0], e.code, msg))
            except urllib.error.URLError:
                pass
            time.sleep(2 * (attempt + 1))
        raise RuntimeError("%s %s failed after retries" % (method, path.split("?")[0]))

    def upsert(self, table, rows, on_conflict, ignore=False, chunk=500):
        if not rows:
            return
        prefer = "resolution=%s,return=minimal" % ("ignore-duplicates" if ignore else "merge-duplicates")
        q = "/rest/v1/%s?on_conflict=%s" % (table, on_conflict)
        for i in range(0, len(rows), chunk):
            self._req("POST", q, rows[i:i + chunk], prefer)

    def get(self, table, filters):
        if self.dry_run:
            return []
        return self._req("GET", "/rest/v1/%s?%s" % (table, urllib.parse.urlencode(filters, safe="().,:")))

    def delete(self, table, filters):
        self._req("DELETE", "/rest/v1/%s?%s" % (table, urllib.parse.urlencode(filters, safe="().,")), None, "return=minimal")


# ----------------------------------------------------------------- one cycle
def now_iso():
    return dt.datetime.now(UTC).isoformat()


def server_to_utc(t_server, offset_h):
    return dt.datetime.fromtimestamp(t_server - offset_h * 3600, UTC).isoformat()


MODE = {0: "demo", 1: "contest", 2: "real"}


def push_host_and_strategies(cfg, supa, state):
    supa.upsert("vps_hosts", [{"id": cfg["vps_id"], "name": cfg.get("vps_name") or cfg["vps_id"],
                               "collector_version": VERSION, "last_seen": now_iso()}], "id")
    strat = load_strategy_rows(cfg)
    if strat:
        named = sorted({s["magic"] for s in strat if s["magic"] is not None})
        if named:   # a placeholder "Magic N" row gives way once the real name is known
            supa.delete("strategies", {"key": "like.magic-*", "magic": "in.(%s)" % ",".join(map(str, named))})
        supa.upsert("strategies", strat, "id", ignore=True)
    return {s["magic"] for s in strat if s["magic"] is not None} | set(state.get("magics_sent", []))


def account_id(a):
    return "%s:%s" % (a["server"], a["login"])


def position_row(acc_id, p, off):
    return {"account_id": acc_id, "ticket": p["ticket"], "symbol": p["symbol"], "type": p["type"],
            "volume": p["volume"], "price_open": p["price_open"], "price_current": p["price_current"],
            "sl": p["sl"], "tp": p["tp"], "swap": p["swap"], "profit": p["profit"], "magic": p["magic"],
            "comment": p["comment"] or None, "time_utc": server_to_utc(p["time"], off)}


def apply_result(cfg, supa, state, path, r, known_magic, snapshot_due, sent_deals=None):
    """Write one terminal's full read. Returns how many deals were new (0 if unknown)."""
    a, off = r["account"], r["server_offset_h"]
    acc_id = account_id(a)
    prev = state.setdefault("terminals", {}).get(path, {})
    supa.upsert("accounts", [{
        "id": acc_id, "login": str(a["login"]), "server": a["server"], "broker": a["company"],
        "name": a["name"], "currency": a["currency"], "leverage": a["leverage"],
        "balance": a["balance"], "equity": a["equity"], "margin": a["margin"], "free_margin": a["margin_free"],
        "floating": a["profit"], "detected_mode": MODE.get(a["trade_mode"], "unknown"),
        "server_gmt_offset_h": off, "vps_id": cfg["vps_id"], "terminal_path": path,
        "connected": r["terminal"]["connected"], "trade_allowed": r["terminal"]["trade_allowed"],
        "updated_at": now_iso()}], "id")
    # strategies first seen by magic number
    new = []
    for m in {d["magic"] for d in r["deals"] if d["type"] in (0, 1)} | {p["magic"] for p in r["positions"]}:
        if m is None or m in known_magic:
            continue
        sysid = system_for_magic(cfg, m)
        new.append({"id": "%s:magic-%d" % (sysid, m), "system_id": sysid, "key": "magic-%d" % m,
                    "name": "Manual trades" if m == 0 else "Magic %d" % m, "magic": m})
        known_magic.add(m)
    if new:
        supa.upsert("strategies", new, "id", ignore=True)
    seen = None if sent_deals is None else sent_deals.setdefault(acc_id, set())
    todo = [d for d in r["deals"] if seen is None or d["ticket"] not in seen]
    deals = [{
        "account_id": acc_id, "ticket": d["ticket"], "order_ticket": d["order"], "position_id": d["position_id"],
        "time_utc": server_to_utc((d["time_msc"] or d["time"] * 1000) / 1000.0, off), "time_server": d["time"],
        "type": d["type"], "entry": d["entry"], "magic": d["magic"], "symbol": d["symbol"] or None,
        "volume": d["volume"], "price": d["price"], "commission": d["commission"] or 0, "swap": d["swap"] or 0,
        "fee": d["fee"] or 0, "profit": d["profit"] or 0, "sl": d.get("sl"), "tp": d.get("tp"),
        "reason": d["reason"], "comment": d["comment"] or None} for d in todo]
    supa.upsert("deals", deals, "account_id,ticket")
    pos = [dict(position_row(acc_id, p, off), updated_at=now_iso()) for p in r["positions"]]
    keep = ",".join(str(p["ticket"]) for p in pos)
    flt = {"account_id": "eq." + acc_id}
    if keep:
        flt["ticket"] = "not.in.(%s)" % keep
    supa.delete("open_positions", flt)
    supa.upsert("open_positions", pos, "account_id,ticket")
    if snapshot_due:
        ts = dt.datetime.now(UTC).replace(second=0, microsecond=0).isoformat()
        supa.upsert("account_snapshots", [{"account_id": acc_id, "ts": ts, "balance": a["balance"],
                                           "equity": a["equity"], "margin": a["margin"], "floating": a["profit"]}],
                    "account_id,ts")
    # only move the window forward once everything above was accepted
    newest = max([d["time"] for d in r["deals"]] or [prev.get("since_server") or 0])
    state["terminals"][path] = {"since_server": max(0, newest - 3 * 86400), "offset": off, "account": acc_id}
    if seen is not None:
        fresh = len(todo) if seen else 0          # the first read after a start is not "new"
        seen.update(d["ticket"] for d in todo)
        return fresh
    return 0


def cycle(cfg, supa, state, terms, snapshot_due):
    """One pass with short-lived readers (used by --once and --dry-run, and when live is off)."""
    known_magic = push_host_and_strategies(cfg, supa, state)
    results = []
    for path in terms:
        prev = state.setdefault("terminals", {}).get(path, {})
        r = run_worker(path, prev.get("since_server"), prev.get("offset", cfg["default_server_gmt_offset_h"]),
                       cfg["history_days_first_run"])
        results.append(r)
        if not r.get("ok"):
            log.warning("terminal %s: %s", path, r.get("error"))
            continue
        apply_result(cfg, supa, state, path, r, known_magic, snapshot_due)
    state["magics_sent"] = sorted(m for m in known_magic if m is not None)
    hb = collect_heartbeats(cfg)
    supa.upsert("heartbeats", hb, "source")
    return results, hb


# ----------------------------------------------------------------- live mode
def someone_watching(cfg, supa):
    if not cfg["live_only_when_viewed"]:
        return True
    since = (dt.datetime.now(UTC) - dt.timedelta(seconds=cfg["viewer_window_seconds"])).strftime("%Y-%m-%dT%H:%M:%SZ")
    rows = supa.get("app_viewers", {"select": "user_id", "seen_at": "gte." + since, "limit": "1"})
    return bool(rows)


def live_payload(cfg, state, feeds, deals_rev):
    accounts, positions = [], []
    for path, f in sorted(feeds.items()):
        m = f.live
        if not m or not f.alive():
            continue
        a = m["account"]
        acc_id = account_id(a)
        off = m.get("server_offset_h", state.get("terminals", {}).get(path, {}).get("offset",
                                                                                   cfg["default_server_gmt_offset_h"]))
        accounts.append({"id": acc_id, "balance": a["balance"], "equity": a["equity"], "margin": a["margin"],
                         "free_margin": a["margin_free"], "floating": a["profit"], "currency": a["currency"],
                         "connected": m["terminal"]["connected"], "trade_allowed": m["terminal"]["trade_allowed"],
                         "read_at": dt.datetime.fromtimestamp(m["ts"], UTC).isoformat()})
        positions += [position_row(acc_id, p, off) for p in m["positions"]]
    return {"v": 1, "vps_id": cfg["vps_id"], "deals_rev": deals_rev, "accounts": accounts, "positions": positions}


def run_live(cfg, supa, state, stop_after=None):
    """Main loop with one long-lived reader per terminal (two programs never attach to one terminal)."""
    feeds, sent_deals, snap_at = {}, {}, {}
    known_magic = set()
    deals_rev = int(time.time())          # any change tells the app to reload trades
    last_scan = last_static = last_viewer_check = last_live = 0.0
    watching, last_sent = False, None
    t_start = time.time()
    try:
        while stop_after is None or time.time() - t_start < stop_after:
            t0 = time.time()
            try:
                scan_due = t0 - last_scan >= cfg["terminal_scan_seconds"]
                if scan_due or any(not f.alive() for f in feeds.values()):
                    wanted = set(terminals_to_read(cfg)) if scan_due else set(feeds)
                    if scan_due:
                        last_scan = t0
                    for path in list(feeds):
                        f = feeds[path]
                        # a reader that stopped is restarted after 20 s (terminal closed, logged out, ...)
                        if path not in wanted or (not f.alive() and t0 - f.started > 20):
                            if not f.alive():
                                log.warning("terminal %s: reader stopped %s", path, f.last_error.strip()[-200:])
                            f.stop()
                            del feeds[path]
                    for path in sorted(wanted - set(feeds)):
                        prev = state.setdefault("terminals", {}).get(path, {})
                        feeds[path] = Feed(cfg, path, prev.get("since_server"),
                                           prev.get("offset", cfg["default_server_gmt_offset_h"]))
                        log.info("reading %s", path)
                if t0 - last_static >= cfg["interval_seconds"]:
                    known_magic |= push_host_and_strategies(cfg, supa, state)
                    hb = collect_heartbeats(cfg)
                    supa.upsert("heartbeats", hb, "source")
                    state["magics_sent"] = sorted(m for m in known_magic if m is not None)
                    save_state(state)
                    last_static = t0
                for path, f in list(feeds.items()):
                    while True:
                        try:
                            m = f.fulls.get_nowait()
                        except queue.Empty:
                            break
                        if m.get("kind") == "error":
                            log.warning("terminal %s: %s", path, m.get("error"))
                            continue
                        acc = account_id(m["account"])
                        due = t0 - snap_at.get(acc, 0) >= cfg["snapshot_seconds"]
                        if apply_result(cfg, supa, state, path, m, known_magic, due, sent_deals):
                            deals_rev += 1
                        if due:
                            snap_at[acc] = t0
                if t0 - last_viewer_check >= cfg["viewer_check_seconds"]:
                    was, watching = watching, someone_watching(cfg, supa)
                    last_viewer_check = t0
                    if watching != was:
                        log.info("app %s: live figures %s", "open" if watching else "closed",
                                 "on" if watching else "paused")
                if watching:
                    p = live_payload(cfg, state, feeds, deals_rev)
                    if p != last_sent or t0 - last_live >= cfg["live_keepalive_seconds"]:
                        supa.upsert("live_state", [{"vps_id": cfg["vps_id"], "payload": p, "updated_at": now_iso()}],
                                    "vps_id")
                        last_sent, last_live = p, t0
            except Exception as e:  # keep running; nothing here can affect trading
                log.error("live loop: %s", e)
            time.sleep(max(0.2, cfg["live_seconds"] - (time.time() - t0)))
    finally:
        for f in feeds.values():
            f.stop()
        save_state(state)


# ----------------------------------------------------------------- inspect
def inspect(cfg):
    print("ADH collector %s - inspect (read-only, nothing is sent)\n" % VERSION)
    terms = terminals_to_read(cfg)
    print("Running MT5 terminals: %d" % len(terms))
    for p in terms:
        r = run_worker(p, None, cfg["default_server_gmt_offset_h"])
        if r.get("ok"):
            a = r["account"]
            print("  %s\n    login %s on %s (%s), %s, balance %.2f %s, server clock UTC%+g, %d deals in 120 days, %d open"
                  % (p, a["login"], a["server"], a["company"], MODE.get(a["trade_mode"]), a["balance"], a["currency"],
                     r["server_offset_h"], len(r["deals"]), len(r["positions"])))
            mags = {}
            for d in r["deals"]:
                if d["type"] in (0, 1) and d["entry"] == 0:
                    mags[d["magic"]] = mags.get(d["magic"], 0) + 1
            print("    magic numbers (entries): " + ", ".join("%s x%d" % kv for kv in sorted(mags.items())))
        else:
            print("  %s\n    could not read: %s" % (p, r.get("error")))
    print("\nStatus files under %s:" % cfg["common_files_dir"])
    files = status_files(cfg)
    for system, p, login, magic in files[:40]:
        txt = read_text(p, 400).replace("\r", "")
        print("  [%s] %s\n      %s" % (system, os.path.relpath(p, cfg["common_files_dir"]),
                                        txt[:300].replace("\n", "\n      ")))
    if len(files) > 40:
        print("  ... and %d more" % (len(files) - 40))
    print("\nStrategy names known: %d" % len(load_strategy_rows(cfg)))


# ----------------------------------------------------------------- main
def setup_logging():
    os.makedirs(os.path.join(HERE, "logs"), exist_ok=True)
    h = logging.handlers.RotatingFileHandler(os.path.join(HERE, "logs", "collector.log"), maxBytes=2_000_000, backupCount=3)
    h.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(message)s"))
    log.addHandler(h)
    log.addHandler(logging.StreamHandler())
    log.setLevel(logging.INFO)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", default=os.path.join(HERE, "config.json"))
    ap.add_argument("--inspect", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--once", action="store_true")
    ap.add_argument("--worker")
    ap.add_argument("--since", type=int, default=0)
    ap.add_argument("--offset", type=float, default=2)
    ap.add_argument("--days", type=int, default=120)
    ap.add_argument("--stream")
    ap.add_argument("--live-seconds", type=float, default=1)
    ap.add_argument("--full-seconds", type=float, default=15)
    ap.add_argument("--run-for", type=float, default=None, help=argparse.SUPPRESS)   # tests
    a = ap.parse_args()
    if a.worker:
        return worker(a.worker, a.since, a.offset, a.days)
    if a.stream:
        return stream_worker(a.stream, a.since, a.offset, a.days, a.live_seconds, a.full_seconds)
    cfg = load_config(a.config)
    if a.inspect:
        return inspect(cfg)
    setup_logging()
    key = load_key(cfg)
    if not a.dry_run and (not cfg["supabase_url"] or not key):
        log.error("Set supabase_url in config.json and put the service key in service_key.txt (or use --dry-run).")
        return 2
    supa = Supa(cfg["supabase_url"], key, dry_run=a.dry_run)
    state = load_state()
    log.info("ADH collector %s started on %s%s", VERSION, cfg["vps_id"], " (dry run)" if a.dry_run else "")
    if cfg["live"] and not (a.once or a.dry_run):
        run_live(cfg, supa, state, a.run_for)
        return 0
    last_snap = 0
    while True:
        t0 = time.time()
        try:
            due = t0 - last_snap >= cfg["snapshot_seconds"]
            res, hb = cycle(cfg, supa, state, terminals_to_read(cfg), due)
            if due:
                last_snap = t0
            save_state(state)
            log.info("cycle ok: %d terminal(s) read, %d status file(s)", sum(1 for r in res if r.get("ok")), len(hb))
        except Exception as e:  # keep running; nothing here can affect trading
            log.error("cycle failed: %s", e)
        if a.once or a.dry_run:
            return 0
        time.sleep(max(1.0, cfg["interval_seconds"] - (time.time() - t0)))


if __name__ == "__main__":
    sys.exit(main() or 0)
