#!/bin/sh
# Forward the relay's port to a connected Quest and open the page in its browser.
# The page must be reached as localhost: WebXR needs a secure context, and the relay
# listens on loopback only.
set -eu
PORT="${PORT:-7333}"
adb reverse "tcp:$PORT" "tcp:$PORT"
# Meta's documented way to open the Quest browser at a URL. A plain VIEW intent to
# com.oculus.browser opens "http://null/" instead.
adb shell am start -n com.oculus.vrshell/.MainActivity -d apk://com.oculus.browser -e uri "http://localhost:$PORT/"
echo "Opened http://localhost:$PORT/ on the headset. Press Enter VR there."
