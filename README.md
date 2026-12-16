# ADH Portfolio Hub

One app for Aztec (MT5 EAs on XAUUSD) and Neuralith (NinjaTrader strategies trading through MT5):
accounts, strategies, trades and performance in one place. View-only. Plan: "ADH Portfolio Hub: app plan" (Claude Doc).

| Folder | What it is | Status |
|---|---|---|
| `web/` | The app (React + Vite). Runs with sample data now; switches to live data with two settings. | Built, tested with sample data |
| `supabase/migrations/` | Database tables, views and access rules. | Applied to Supabase project adh-portfolio-hub (Mumbai, free plan) on 16 Dec 2026 |
| `collector/` | Read-only Python reader for each VPS: MT5 deals, positions, account figures, EA status files. | Built, tested against a fake MT5; not installed on any VPS |
| `tests/` | End-to-end test for the collector (fake MT5 + local Postgres). | Passing |

## Order to go live
1. On each VPS: `pip install MetaTrader5`, then run `collector/INSPECT.bat`. It sends nothing; it lists the terminals, accounts and magic numbers it finds.
2. Fill `collector/strategies_map.json` with your strategy names and magic numbers, put the service key in `collector/service_key.txt` (it never goes in the website), and start `START_COLLECTOR.bat`.
3. Follow "Switch to live data" in `web/README.md`: add your login, put yourself on the access list, add the publishable key.
4. Later, if you want it online: deploy `web/` (for example to Vercel).

Nothing here changes Aztec Control, the Neuralith dashboard, the EAs, routing files or any existing Supabase project.
