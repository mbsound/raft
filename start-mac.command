#!/bin/bash
# Double-click to start RAFT on macOS. Needs Node.js 18+ (https://nodejs.org).
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is not installed. Get the LTS installer from https://nodejs.org and try again."
  read -n 1 -s -r -p "Press any key to close."
  exit 1
fi
node server.js
