# ADH Portfolio Hub collector

Reads trades, open positions and balances from every running MT5 terminal on this VPS, plus the
Aztec and Neuralith status files, and sends them to the ADH Portfolio Hub database.

**Read-only.** It never places, changes or closes an order, never writes to an EA, panel,
control or routing file, and never starts or logs in a terminal. Stopping it has no effect on trading.

## Set up (once per VPS)
1. Copy this folder to the VPS, e.g. `C:\ADH\collector`.
2. Python 3.9+ and the `MetaTrader5` package (`pip install MetaTrader5`; Aztec Control's MT5 check may already use it).
3. Copy `config.example.json` to `config.json`; set `vps_id` (a short name per VPS) and `supabase_url`.
4. Put the database service key in `service_key.txt` (stays on the VPS only; never in the website).
5. Run `INSPECT.bat`: lists each terminal's login, magic numbers and the status files found. Sends nothing.
6. Optional: copy `strategies_map.example.json` to `strategies_map.json` and give magic numbers their names.
   Unnamed magics show as "Magic N" under Aztec (77000-77999) or Neuralith (880000-979999) and can be renamed in the app.
7. Run `START_COLLECTOR.bat` (restarts itself if it stops). Logs: `logs\collector.log` (rotated at 2 MB).

## What it reads
- MT5 (through the MetaTrader5 package, read calls only): account info, open positions, deal history
  (120 days on first run, then a rolling 3-day overlap), server clock offset from the newest tick.
- `Common\Files\Aztec\hb_<login>_<magic>.json` and `Common\Files\NeuralithNT\**\*status*`: stored as-is.
