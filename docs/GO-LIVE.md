# Connect Aztec and Neuralith to ADH Portfolio Hub

## How the two systems reach the app

**Aztec (gold, MT5).** Each Aztec EA runs in an MT5 terminal on XAUUSD with its own magic number in the
77000s (VWAPFlow VF1-VF6, Fix Fade Daily, OpenFlow, WeekendFollow 77061 and the rest). AztecLink, inside every
EA, reads `Common\Files\Aztec\control.csv` and writes heartbeat and deal files there. Aztec Control
(http://localhost:8790 on the VPS) steers which strategy trades on which account and at what size. The Aztec
OF Engine (Python) runs paper and MT5-demo accounts.

**Neuralith (Nasdaq, NinjaTrader to MT5).** The NinjaTrader strategies decide on NQ/MNQ futures data. The core
sends BUY / SELL / CLOSE files per MT5 account through `Common\Files\NeuralithNT`, and EA 2.x in each MT5
terminal places the trade with the strategy's magic number (880000-979999). The Neuralith dashboard steers
routing per account.

**What the app reads.** Both systems end up as MT5 trades with a magic number, so the collector reads MT5
itself (read-only): balances, open positions and closed deals for every running terminal, plus the Aztec and
Neuralith status files. It never writes to an EA, panel, control or routing file and never places or closes
an order. Aztec Control, the Neuralith dashboard and the EAs stay exactly as they are.

Not shown in the app: Aztec engine accounts that are paper only (no MT5 terminal), and Neuralith's futures
simulation result (the app shows the MT5 fills).

```
MT5 terminals on the VPS ──> collector (Python, read-only) ──> Supabase adh-portfolio-hub ──> phone app
```

## A. Supabase (once)
1. Open the Supabase dashboard, project **adh-portfolio-hub**. In **Project Settings > API Keys**, copy the
   **publishable key** (for the phone) and the **secret key** (for the collector). The secret key only ever
   goes into `service_key.txt` on the VPS, never into the app or GitHub.
2. **Authentication > Users > Add user > Create new user**: your email and a password, with auto confirm on.
3. **Authentication > Sign In / Providers**: turn off **Allow new users to sign up**.

## B. Each VPS that runs MT5 terminals
4. Download this repository as a ZIP from GitHub and copy the `collector` folder to `C:\ADH\collector`.
5. In Command Prompt: `python --version` (3.9 or newer), then `pip install MetaTrader5`.
6. Copy `config.example.json` to `config.json` and set:
   - `vps_id`: a short name, different on each VPS (for example `vps1`)
   - `vps_name`: the name you want to see in the app
   - `supabase_url`: your project address from step 1
   - `registries` (optional, gives strategies their names):
     ```json
     "registries": [
       {"system": "aztec", "path": "C:\\...\\AztecControl\\strategies.json"},
       {"system": "neuralith", "path": "C:\\Users\\Administrator\\Desktop\\OrderFlow\\ninjatrader_live\\dashboard\\strategies.json"}
     ]
     ```
7. Create `service_key.txt` in the same folder with the secret key in it.
8. With the MT5 terminals running and logged in, double-click `INSPECT.bat`. It sends nothing. Check that every
   terminal shows the right login, and that the magic numbers are 77xxx for Aztec and 880000-979999 for
   Neuralith. Run it as the same Windows user that runs MT5, because MT5's Common folder belongs to that user.
9. Double-click `START_COLLECTOR.bat`. To start it after a reboot, put a shortcut to it in `shell:startup`.
   Its log is `logs\collector.log`.

## C. Phone
10. Install the Android app from the `android-latest` release on GitHub.
11. Open the app. It is already connected to adh-portfolio-hub (the project address and publishable key are built
    in), so it goes straight to sign-in. Sign in with the email and password from step 2.
12. The first time, the app says you have no access yet and shows your user id with a copy button. Add that id to
    the access list in the Supabase SQL editor:
    ```sql
    insert into public.app_users (user_id) values ('<your user id>');
    ```
13. Pull down to refresh. Home should show your real accounts as Online, and System health should show each VPS.

## Real time
Once the collector runs and you're signed in, Home and Accounts show a green **Live · now** line. While the app
is on screen, equity, open P/L and open positions update about every second, and a closed trade shows up in
Latest trades within a couple of seconds. The collector only sends these live figures while the app is open
(it checks every 10 seconds), so the first live update can take up to 10 seconds after you open the app.
Nothing to switch on: it's on by default (`"live": true` in `config.json`).

If the line turns amber ("last update ... ago"), the collector on that VPS has stopped or lost its connection;
the app keeps refreshing from the database every 30 seconds.

## If something looks wrong
- An account shows Offline: its MT5 terminal is closed or the collector is not running on that VPS.
- A strategy shows as "Magic N": add it to `strategies_map.json` or a registry, or rename it in the app.
- The live line stays amber: check that `START_COLLECTOR.bat` is running and that `logs\collector.log`
  says "app open: live figures on" a few seconds after you open the app.
- Times look off by hours: set `default_server_gmt_offset_h` in `config.json` to the broker's server offset.
