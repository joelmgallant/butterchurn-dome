#!/bin/sh
# Forward the relay's port to a connected Quest and open the page in its browser.
# The page must be reached as localhost: WebXR needs a secure context, and the relay
# listens on loopback only.
set -eu
PORT="${PORT:-7333}"
adb reverse "tcp:$PORT" "tcp:$PORT"
adb shell am start -a android.intent.action.VIEW -d "http://localhost:$PORT/" com.oculus.browser
echo "Opened http://localhost:$PORT/ on the headset. Press Enter VR there."
