#!/bin/sh
# Run from the source root, with DSH_CLI pointing to a local dsh bin.js,
# or the dsh command on PATH. Keeps the isolated test profile under .local.
set -eu
mkdir -p .local/shots
export HOME="$(mktemp -d "$PWD/.local/test-home.XXXXXX")"
export DSH_HOME="$HOME/.dsh"
if [ "${TEST_PRESETS:-0}" = 1 ]; then
  export DSH_PORT=19425 PROVIDER_PORT=19426 DSH_LOG=.local/dsh-presets.log
else
  export DSH_PORT=19415 PROVIDER_PORT=19416 DSH_LOG=.local/dsh.log
fi
export DEEPSEEK_BASE_URL="http://127.0.0.1:$PROVIDER_PORT"
export DEEPSEEK_API_KEY=sk-00000000000000000000000000000000
run_cli() {
  if [ -n "${DSH_CLI:-}" ]; then
    exec node "$DSH_CLI" "$@"
  else
    exec dsh "$@"
  fi
}
package="$PWD/outputs/$(node -p 'const p = require("./package.json"); p.name + "-" + p.version').tgz"
(run_cli plugin --profile web add "$package" --offline --ignore-scripts)
cmp client.js "$DSH_HOME/profiles/web/node_modules/dsh-visual-response/client.js"
(run_cli web --host 127.0.0.1 --port "$DSH_PORT" --no-open) >"$DSH_LOG" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
i=0
until grep -q "http://127.0.0.1:$DSH_PORT" "$DSH_LOG"; do
  kill -0 "$pid" || exit 1
  i=$((i+1))
  if [ "$i" -gt 100 ]; then exit 1; fi
  sleep 0.1
done
if [ "${TEST_PRESETS:-0}" = 1 ]; then
  node test/presets.mjs
  exit 0
fi
node test/repair-host.mjs
node test/modes.mjs
TEST_STREAM=1 node test/dsh.mjs
node test/dsh.mjs
TEST_FALLBACK=1 node test/dsh.mjs
