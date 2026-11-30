#!/usr/bin/env bash
set -euo pipefail

MINIMUM_NODE_MAJOR=20

cd "$(dirname "$0")"

pass() { printf '  [ok]      %s\n' "$1"; }
todo() { printf '  [to do]   %s\n' "$1"; TODO_COUNT=$((TODO_COUNT + 1)); }
stop() { printf '  [stopped] %s\n' "$1"; exit 1; }

TODO_COUNT=0

node_major() {
  node --version 2>/dev/null | sed -E 's/^v([0-9]+).*/\1/'
}

has_current_node() {
  command -v node >/dev/null 2>&1 && [ "$(node_major)" -ge "$MINIMUM_NODE_MAJOR" ]
}

offer_node_install() {
  if ! command -v brew >/dev/null 2>&1; then
    stop "Node.js $MINIMUM_NODE_MAJOR or later is necessary. Install it from https://nodejs.org and run this script again."
  fi
  printf 'Node.js %s or later is necessary. Install it now with Homebrew? [y/N] ' "$MINIMUM_NODE_MAJOR"
  read -r answer
  case "$answer" in
    y | Y | yes | Yes) brew install node ;;
    *) stop "Install Node.js from https://nodejs.org and run this script again." ;;
  esac
}

echo "Job application agent: setup check"
echo

has_current_node || offer_node_install
has_current_node || stop "Node.js is still older than version $MINIMUM_NODE_MAJOR. Open a new terminal and run this script again."
pass "Node.js $(node --version)"

npm install --no-fund --no-audit --loglevel=error
pass "Packages installed"

node bin/init.js >/dev/null
pass "Your data folder is ready: private/ (git ignores it)"

if node --test >/dev/null 2>&1; then
  pass "Self-test passed"
else
  stop "The self-test failed. Run 'npm test' to see the cause."
fi

if node -e "import('chrome-launcher').then((m) => m.getChromePath())" >/dev/null 2>&1; then
  pass "Google Chrome found"
else
  todo "Install Google Chrome: https://www.google.com/chrome (the agent makes PDF files with it)"
fi

echo
echo "These items are in the Claude app. This script cannot check them:"
echo "  - Claude desktop app (Code tab) or Claude Code: https://claude.com/download"
echo "  - Claude in Chrome extension, signed in with the same Claude account"
echo "  - Connectors in the Claude settings: Gmail (necessary), Google Sheets, Indeed (optional)"
echo
echo "Have these ready: your resume (PDF or Word), and a blank Google Sheet (open sheets.new)."
echo

if [ "$TODO_COUNT" -gt 0 ]; then
  echo "Do the items marked [to do]. Then continue with the next step."
fi
echo "Next step: open this folder in the Claude app and type  /job-setup"
