# ADH Portfolio Hub (web app)

One place to see Aztec and Neuralith: accounts, strategies, trades and performance.
View-only: nothing here can open, close or change a trade, an EA or a panel.

## Screens
- **Overview**: today and period profit, running profit per system, open trades, latest trades, live status.
- **Accounts**: every MT5 account with balance, equity, open P&L and profit; click one for its curve, drawdown, strategies and trades.
- **Strategies**: every strategy by magic number with trades, win rate, profit factor, drawdown and net; click one for its curve, daily bars, by-account and by-month tables, and backtest figures if you add them.
- **Trades**: every closed trade with filters by system, account, strategy and side, and a CSV download.
- **Performance**: running profit, each day, drawdown, profit by hour of entry (India time) and a strategy-by-month grid.
- **System**: when each VPS collector, account and EA status file last reported.

Money toggle at the top: **$50k basis** rescales each trade to a $50,000 account using the balance when it opened; **Account $** shows real dollars. Balances and open P&L are always real dollars. Trading days start 17:00 New York, the same as Aztec Control and the Neuralith dashboard. Times show in India time.

## Run it
```
npm install
npm run dev        # opens on http://localhost:5173 with sample data
npm test           # maths and sample-data tests
node scripts/smoke.mjs   # renders every screen with sample data
npm run build      # static site in dist/
```
With no Supabase settings the app shows **sample data** and says so on every screen. Add `?demo` to the address to force sample data.

## Switch to live data (when you're ready)
1. The collector must be running on each VPS (see `../collector/README.md`). It writes to Supabase with the service key, which stays on the VPS.
2. In Supabase (project **adh-portfolio-hub**), Authentication > Users > Add user, with your email and a password. Then in Authentication > Sign In / Providers, turn off "Allow new users to sign up" so nobody else can make an account.
3. Put yourself on the access list (SQL editor), with your own email:
   ```sql
   insert into public.app_users (user_id)
   select id from auth.users where email = 'YOUR-EMAIL' on conflict do nothing;
   ```
4. Copy `.env.example` to `.env.local` and paste the **publishable** key from Project Settings > API keys. Never put the service key in the website.
5. `npm run dev` now asks you to sign in and shows your real data, refreshing every 30 seconds.
6. To put it online later (for example on Vercel): build command `npm run build`, output `dist`, the same two `VITE_` settings as environment variables, and add the site address under Supabase Authentication > URL Configuration so email sign-in links work.

## How the data fits together
- The collector copies MT5 deal history, open positions, account figures and the EA status files into Supabase. It only reads.
- The database view `closed_trades` turns deals into one row per closed position, with net, % of balance, net on $50k and lots on $50k.
- A strategy is matched to its trades by magic number. A magic that isn't in your strategy list shows as "Magic N" until you add it to `strategies_map.json` on the collector.
- Row level security: only signed-in users on `app_users` can read anything. From the app you can change only your own labels: account name, type and hidden, and strategy name, status and notes. These are labels in this app only.

## Files
- `src/lib/data/live.js`: everything read from Supabase.
- `src/lib/data/demo.js`: the sample data.
- `src/lib/data/normalize.js`: one model for both sources.
- `src/lib/stats.js`: win rate, profit factor, drawdown, daily and monthly totals.
- `src/pages/*`: the six screens.
