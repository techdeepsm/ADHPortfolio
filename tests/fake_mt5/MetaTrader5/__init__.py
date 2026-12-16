"""Stand-in for the MetaTrader5 package (tests only). Server clock = UTC+2."""
import json, os, time
from collections import namedtuple
OFF = 2 * 3600
A = namedtuple("A", "login server company name currency leverage balance equity margin margin_free profit trade_mode")
T = namedtuple("T", "connected trade_allowed")
S = namedtuple("S", "name visible")
K = namedtuple("K", "time")
D = namedtuple("D", "ticket order position_id time time_msc type entry magic symbol volume price commission swap fee profit sl tp reason comment")
P = namedtuple("P", "ticket time type magic symbol volume price_open price_current sl tp swap profit comment")
_calls = []
def initialize(path=None, timeout=0): _calls.append(("initialize", path)); return "missing" not in (path or "")
def last_error(): return (-10003, "fake")
def shutdown(): pass
def account_info(): return A(111, "Vantage-Demo", "Vantage", "Deep", "USD", 500, 100000.0, 100137.2, 50.0, 99950.0, 0.0, 0)
def terminal_info(): return T(True, True)
def symbols_get(): return [S("XAUUSD", True), S("HIDDEN", False)]
def symbol_info_tick(n): return K(int(time.time()) + OFF - 5)
_now = int(time.time()) + OFF
def history_deals_get(a, b):
    t0 = _now - 3600
    rows = [D(1, 11, 500, t0, (t0) * 1000, 0, 0, 77001, "XAUUSD", 0.4, 2650.0, -2.8, 0, 0, 0, 2645.0, 0, 3, "VF1"),
            D(2, 12, 500, t0 + 1200, (t0 + 1200) * 1000, 1, 1, 77001, "XAUUSD", 0.2, 2655.0, 0, 0, 0, 100.0, 0, 0, 4, "tp"),
            D(3, 13, 500, t0 + 2400, (t0 + 2400) * 1000, 1, 1, 0, "XAUUSD", 0.2, 2652.0, 0, 0, 0, 40.0, 0, 0, 0, ""),
            D(4, 0, 0, t0 - 86400, (t0 - 86400) * 1000, 2, 0, 0, "", 0, 0, 0, 0, 0, 100000.0, 0, 0, 0, "deposit"),
            D(5, 15, 600, t0 + 100, (t0 + 100) * 1000, 1, 0, 912345, "NAS100", 1.0, 21000.0, 0, 0, 0, 0, 0, 0, 3, "NTDR")]
    if _closed():   # FAKE_MT5_STATE file says position 600 was closed
        rows.append(D(6, 16, 600, _now + 5, (_now + 5) * 1000, 0, 1, 912345, "NAS100", 1.0, 21010.0, 0, 0, 0, -10.0, 0, 0, 4, "NTDR close"))
    return [r for r in rows if a <= r.time <= b]
def _closed():
    f = os.environ.get("FAKE_MT5_STATE")
    return bool(f and os.path.exists(f) and json.load(open(f)).get("closed"))
def positions_get():
    if _closed(): return []
    return [P(600, _now - 3500, 1, 912345, "NAS100", 1.0, 21000.0, 20990.0, 21030.0, 20950.0, 0, 10.0, "NTDR")]
