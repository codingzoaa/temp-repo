#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
[[ $EUID == 0 ]] || { echo 'Use sudo bash install.sh'; exit 1; }
NODE=$(command -v node)
"$NODE" -e 'if(+process.versions.node.split(".")[0]<22)process.exit(1)'
"$NODE" --check collector.mjs
"$NODE" --input-type=module <<'JS'
const r=await fetch('https://api.bitget.com/api/v2/public/time',{redirect:'error',signal:AbortSignal.timeout(10000)})
if(!r.ok||(await r.json()).code!=='00000')throw Error('Public clock failed: '+r.status)
JS
install -d -m 755 /opt/bitget-ledger
install -m 644 collector.mjs /opt/bitget-ledger/
umask 077
if [[ ! -s /etc/bitget-ledger.env ]]; then
  tmp=$(mktemp)
  trap 'rm -f "$tmp"' EXIT
  for key in BITGET_API_KEY BITGET_SECRET_KEY BITGET_PASSPHRASE INGEST_TOKEN; do
    read -rs -p "$key: " value </dev/tty
    echo
    [[ -n "$value" && "$value" != *"'"* ]] || exit 1
    printf "%s='%s'\n" "$key" "$value" >> "$tmp"
  done
  install -m 600 "$tmp" /etc/bitget-ledger.env
fi
cat > /etc/systemd/system/bitget-ledger.service <<UNIT
[Unit]
Description=Read Bitget UTA USDT fills
After=network-online.target
[Service]
Type=oneshot
DynamicUser=yes
Environment=SOURCE=linux
EnvironmentFile=/etc/bitget-ledger.env
ExecStart=$NODE /opt/bitget-ledger/collector.mjs
TimeoutStartSec=210
NoNewPrivileges=yes
ProtectHome=yes
ProtectSystem=strict
PrivateTmp=yes
UNIT
cat > /etc/systemd/system/bitget-ledger.timer <<'UNIT'
[Unit]
Description=Bitget ledger timer
[Timer]
OnCalendar=*-*-* *:00/5:00
Persistent=true
AccuracySec=5s
[Install]
WantedBy=timers.target
UNIT
chmod 644 /etc/systemd/system/bitget-ledger.{timer,service}
systemctl daemon-reload
systemctl start bitget-ledger.service
systemctl enable --now bitget-ledger.timer
