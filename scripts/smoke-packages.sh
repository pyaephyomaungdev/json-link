#!/usr/bin/env bash
# Installs the built packages from their tarballs, the way npm users get them, and runs them.
# Needs `npm run build`, `plugin:build`, `mcp:build` and `create:build` first.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

for dir in mcp packages/vite-plugin packages/create-jsonlink; do
  (cd "$root/$dir" && npm pack --silent --pack-destination "$work" >/dev/null)
done

cd "$work"
echo '{"private":true}' > package.json
npm install --silent --no-audit --no-fund --legacy-peer-deps ./*.tgz

echo '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' \
  | node_modules/.bin/jsonlink-mcp 2>/dev/null | grep -q '"lint_translations"'
echo "ok: jsonlink-mcp answers when started through its bin link"

mkdir -p src/locales
echo '{"place":"Place {n}"}' > src/locales/en.json
echo '{"place":"နေရာ {n}"}' > src/locales/my.json
node_modules/.bin/jsonlink lint >/dev/null
echo "ok: jsonlink lint passes on clean locales"

test -f node_modules/@jsonlink/vite-plugin/client/index.html
test -x node_modules/.bin/create-jsonlink
echo "ok: dashboard client and create-jsonlink are packaged"
