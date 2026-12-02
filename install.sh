#!/bin/zsh
# Napoleon HQ-ni macOS istifadəçi LaunchAgent-i kimi quraşdırır (login-də başlayır, düşsə yenidən qalxır; root lazım deyil).
#   ./install.sh          quraşdır / yenilə və işə sal
#   ./install.sh remove   dayandır və plist-i logs/-a köçür (silmir)
#   ./install.sh status
# Ayarlar office.config.json-dadır (nümunə: office.config.example.json).
set -euo pipefail
OFFICE=${0:A:h}; LOGS=$OFFICE/logs
NODE=${NODE:-}
[[ -z $NODE && -x /opt/homebrew/opt/node@22/bin/node ]] && NODE=/opt/homebrew/opt/node@22/bin/node
[[ -z $NODE ]] && NODE=$(command -v node || true)
[[ -z $NODE ]] && { echo "✖ node tapılmadı (Node 22+ lazımdır)"; exit 1; }
PLIST=~/Library/LaunchAgents/com.agentcompany.office.plist
URL=$(cd $OFFICE && $NODE -e "import('./server/config.js').then(c => console.log('http://' + c.HOST + ':' + c.PORT))")
case ${1:-install} in
  install)
    mkdir -p $LOGS
    [[ -f $OFFICE/office.config.json ]] || echo "ⓘ office.config.json yoxdur: default-lar işləyir (bütün Claude Code session-ları). Nümunə: office.config.example.json"
    echo "→ npm install"; (cd $OFFICE && PATH=${NODE:h}:$PATH npm install --silent --omit=dev)
    echo "→ plist yazılır: $PLIST"
    sed -e "s|__NODE__|$NODE|g" -e "s|__OFFICE__|$OFFICE|g" -e "s|__LOGS__|$LOGS|g" \
      $OFFICE/launchd/com.agentcompany.office.plist.template > $PLIST
    launchctl bootout gui/$UID $PLIST 2>/dev/null || true
    launchctl bootstrap gui/$UID $PLIST
    echo "✔ işləyir: $URL  (log: $LOGS/launchd-office.log)"
    echo "  login-də özü başlayır, düşsə launchd yenidən qaldırır (KeepAlive)." ;;
  remove)
    launchctl bootout gui/$UID $PLIST 2>/dev/null || true
    mkdir -p $LOGS
    [[ -f $PLIST ]] && mv $PLIST $LOGS/ && echo "✖ dayandırıldı, plist logs/-a köçdü" ;;
  status)
    launchctl list | grep com.agentcompany.office || echo "yüklənməyib" ;;
esac
