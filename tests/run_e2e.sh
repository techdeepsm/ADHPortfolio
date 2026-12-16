#!/bin/bash
# End-to-end test: fake MT5 + fake status files -> collector -> local Postgres with the real schema.
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
W=/tmp/adhtest; rm -rf $W; mkdir -p $W/common/Aztec $W/common/NeuralithNT/accounts/111
cp $ROOT/collector/adh_collector.py $W/
P="psql -h /tmp/pgt -p 54329 -U postgres -v ON_ERROR_STOP=1 -qtA"
$P -c "drop schema public cascade; create schema public; grant usage on schema public to authenticated, anon, service_role;" 2>/dev/null
$P -f $ROOT/supabase/migrations/0001_init.sql >/dev/null 2>&1
echo '{"magic":77001,"on":1,"route":"risk","guard":1}' > $W/common/Aztec/hb_111_77001.json
printf 'connected=1;balance=100000;equity=100137.2\n' > $W/common/NeuralithNT/accounts/111/status.txt
echo '[{"system":"aztec","key":"VF1","name":"VWAPFlow VF1","magic":77001}]' > $W/strategies_map.json
cat > $W/config.json <<J
{"vps_id":"webyne","supabase_url":"http://127.0.0.1:54400","terminals":["C:/MT5/Vantage/terminal64.exe","C:/MT5/missing/terminal64.exe"],
 "assume_running":true,"common_files_dir":"$W/common","interval_seconds":1}
J
echo testkey > $W/service_key.txt
python3 $ROOT/tests/mock_rest.py 54400 $W/rest.log & MP=$!; sleep 1
export PYTHONPATH=$ROOT/tests/fake_mt5
python3 $W/adh_collector.py --once 2>&1 | tail -3
python3 $W/adh_collector.py --once 2>&1 | tail -1      # second run: must be idempotent
kill $MP
echo "--- REST errors:"; grep -v '"err": null' $W/rest.log || echo none
echo "--- accounts:"; $P -c "select id, detected_mode, balance, server_gmt_offset_h, connected from accounts"
echo "--- strategies:"; $P -c "select id, name, magic from strategies order by id"
echo "--- deals:"; $P -c "select count(*), min(time_utc) from deals"
echo "--- closed trades:"; $P -c "select position_id, side, volume, net, round(net_50k,2), strategy_name, system_id from closed_trades"
echo "--- open:"; $P -c "select ticket, symbol, magic, profit from open_positions"
echo "--- heartbeats:"; $P -c "select source, system_id, login, magic, payload from heartbeats order by 1"
echo "--- snapshots:"; $P -c "select count(*) from account_snapshots"
echo "--- dry run:"; rm -rf $W/outbox; python3 $W/adh_collector.py --dry-run >/dev/null 2>&1; wc -l < $W/outbox/requests.jsonl
echo "--- inspect:"; python3 $W/adh_collector.py --inspect | head -20
