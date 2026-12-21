#!/bin/sh
# dome: run Butterchurn Dome with one command.
#
#   dome            build the page, start the relay if it is not running, link the
#                   headset over ADB and open the page in its browser
#   dome headset    only (re)link the headset and open the page; use this when the
#                   visuals freeze on one preset, which means the ADB link dropped
#   dome status     show whether the relay is up and which headsets are linked
#   dome logs       follow the relay log
#   dome stop       stop the relay
#
# Anything after "dome" or "dome headset" that is not a command is used as the page's
# query string, for example: dome "hud=1&res=2048"
set -eu

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PORT="${PORT:-7333}"
LOG="$ROOT/.relay.log"
ADDRESS_FILE="$ROOT/.quest-address"
ADB_TCP_PORT=5555

relay_pid() {
  lsof -nP -t -iTCP:"$PORT" -sTCP:LISTEN 2>/dev/null | head -1
}

start_relay() {
  cd "$ROOT"
  echo "Building the page..."
  npm run --silent build >/dev/null
  if [ -n "$(relay_pid)" ]; then
    echo "Relay already running on port $PORT (pid $(relay_pid))."
    return
  fi
  nohup npm run --silent start >>"$LOG" 2>&1 &
  for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do
    [ -n "$(relay_pid)" ] && break
    sleep 0.25
  done
  if [ -z "$(relay_pid)" ]; then
    echo "The relay did not start. Last lines of $LOG:" >&2
    tail -5 "$LOG" >&2
    exit 1
  fi
  echo "Relay started on http://localhost:$PORT (pid $(relay_pid), log $LOG)."
}

linked_devices() {
  adb devices | awk 'NR > 1 && $2 == "device" { print $1 }'
}

is_wireless() {
  case "$1" in *:*) return 0 ;; *) return 1 ;; esac
}

# With the headset on USB, also bring up Wi-Fi ADB so the cable can come out.
add_wireless_link() {
  serial="$1"
  address="$(adb -s "$serial" shell ip -4 addr show wlan0 2>/dev/null | awk '/inet / { sub("/.*", "", $2); print $2 }')"
  if [ -z "$address" ]; then
    echo "Headset is not on Wi-Fi; staying on USB."
    return
  fi
  adb -s "$serial" tcpip "$ADB_TCP_PORT" >/dev/null
  sleep 3
  adb connect "$address:$ADB_TCP_PORT" >/dev/null
  echo "$address:$ADB_TCP_PORT" >"$ADDRESS_FILE"
  sleep 1
}

link_headset() {
  query="${1:-}"
  if [ -z "$(linked_devices)" ] && [ -f "$ADDRESS_FILE" ]; then
    echo "Reconnecting to the headset at $(cat "$ADDRESS_FILE")..."
    adb connect "$(cat "$ADDRESS_FILE")" >/dev/null || true
    sleep 1
  fi
  if [ -z "$(linked_devices)" ]; then
    echo "No headset on ADB. Plug it in once (after a headset reboot) and run: dome headset"
    echo "Desktop view: http://localhost:$PORT/"
    return
  fi

  wireless="$(linked_devices | while read -r device; do is_wireless "$device" && echo "$device"; done | head -1)"
  if [ -z "$wireless" ]; then
    add_wireless_link "$(linked_devices | head -1)"
  fi

  # The page must be reached as localhost: WebXR needs a secure context, and the relay
  # listens on loopback only. Forward the port on every link so either one works.
  for device in $(linked_devices); do
    adb -s "$device" reverse "tcp:$PORT" "tcp:$PORT" >/dev/null
    echo "Linked $device"
  done

  url="http://localhost:$PORT/"
  [ -n "$query" ] && url="$url?$query"
  target="$(linked_devices | head -1)"
  # Meta's documented way to open the Quest browser at a URL. A plain VIEW intent to
  # com.oculus.browser opens "http://null/" instead. The remote shell re-parses the
  # command, so the URL is quoted again to keep any "&" in it.
  adb -s "$target" shell "am start -n com.oculus.vrshell/.MainActivity -d apk://com.oculus.browser -e uri '$url'" >/dev/null
  echo "Opened $url on the headset. Press Enter VR there."
  if linked_devices | grep -q ":"; then
    echo "Wi-Fi link is up: the cable can come out. If the visuals freeze, run: dome headset"
  fi
}

show_status() {
  if [ -n "$(relay_pid)" ]; then
    echo "Relay: running on http://localhost:$PORT (pid $(relay_pid))"
    [ -f "$LOG" ] && tail -1 "$LOG" | sed 's/^/  last event: /'
  else
    echo "Relay: stopped"
  fi
  if [ -n "$(linked_devices)" ]; then
    linked_devices | sed 's/^/Headset: /'
  else
    echo "Headset: not linked"
  fi
}

stop_relay() {
  pid="$(relay_pid)"
  if [ -z "$pid" ]; then
    echo "Relay is not running."
    return
  fi
  kill "$pid"
  echo "Relay stopped (pid $pid)."
}

case "${1:-up}" in
  up)
    start_relay
    link_headset "${2:-}"
    ;;
  headset)
    link_headset "${2:-}"
    ;;
  status) show_status ;;
  logs) tail -f "$LOG" ;;
  stop) stop_relay ;;
  -h | --help | help) sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//' ;;
  *)
    # Not a command: treat it as the page's query string.
    start_relay
    link_headset "$1"
    ;;
esac
