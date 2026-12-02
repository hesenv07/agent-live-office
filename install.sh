#!/bin/zsh
# Installs Napoleon HQ as a macOS user LaunchAgent (starts at login, restarts if it crashes; no root needed).
#   ./install.sh          install / update and start
#   ./install.sh remove   stop and move the plist to logs/ (does not delete it)
#   ./install.sh status
# Settings live in office.config.json (example: office.config.example.json).
set -euo pipefail
OFFICE=${0:A:h}; LOGS=$OFFICE/logs
NODE=${NODE:-}
[[ -z $NODE && -x /opt/homebrew/opt/node@22/bin/node ]] && NODE=/opt/homebrew/opt/node@22/bin/node
[[ -z $NODE ]] && NODE=$(command -v node || true)
[[ -z $NODE ]] && { echo "✖ node not found (Node 22+ required)"; exit 1; }
PLIST=~/Library/LaunchAgents/com.agentcompany.office.plist
URL=$(cd $OFFICE && $NODE -e "import('./server/config.js').then(c => console.log('http://' + c.HOST + ':' + c.PORT))")
case ${1:-install} in
  install)
    mkdir -p $LOGS
    [[ -f $OFFICE/office.config.json ]] || echo "ⓘ no office.config.json: using defaults (all Claude Code sessions). Example: office.config.example.json"
    echo "→ npm install"; (cd $OFFICE && PATH=${NODE:h}:$PATH npm install --silent --omit=dev)
    echo "→ writing plist: $PLIST"
    sed -e "s|__NODE__|$NODE|g" -e "s|__OFFICE__|$OFFICE|g" -e "s|__LOGS__|$LOGS|g" \
      $OFFICE/launchd/com.agentcompany.office.plist.template > $PLIST
    launchctl bootout gui/$UID $PLIST 2>/dev/null || true
    launchctl bootstrap gui/$UID $PLIST
    echo "✔ running: $URL  (log: $LOGS/launchd-office.log)"
    echo "  starts at login; launchd restarts it if it crashes (KeepAlive)." ;;
  remove)
    launchctl bootout gui/$UID $PLIST 2>/dev/null || true
    mkdir -p $LOGS
    [[ -f $PLIST ]] && mv $PLIST $LOGS/ && echo "✖ stopped, plist moved to logs/" ;;
  status)
    launchctl list | grep com.agentcompany.office || echo "not loaded" ;;
esac
