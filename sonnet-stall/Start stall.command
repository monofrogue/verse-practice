#!/bin/bash
cd "$(dirname "$0")" || exit 1
python3 - <<'PY'
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import subprocess
import webbrowser

# Serve only this stall folder. A fixed port keeps browser scores accessible on return.
port = 8773
try:
    server = ThreadingHTTPServer(('', port), SimpleHTTPRequestHandler)
except OSError as error:
    raise SystemExit(f'Could not open port {port}. Close the previous stall launcher and try again. {error}')
addresses = []
for interface in ('en0', 'en1', 'en2'):
    result = subprocess.run(['ipconfig', 'getifaddr', interface], capture_output=True, text=True)
    if result.returncode == 0:
        addresses.append(result.stdout.strip())
if not addresses:
    raise SystemExit('Connect the laptop to Wi-Fi or Ethernet, then open the launcher again.')
address = f'http://{addresses[0]}:{port}/index.html#desk'
print(f'Opening the test desk at {address}\nKeep this window open during the stall.', flush=True)
webbrowser.open(address)
server.serve_forever()
PY
