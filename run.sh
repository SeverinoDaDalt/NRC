#!/usr/bin/env bash
set -euo pipefail
project_dir="$(cd -- "$(dirname -- "$0")" && pwd)"
if [[ -n "${NRC_NODE:-}" ]]; then
  exec "$NRC_NODE" "$project_dir/engine/runner.js"
fi
if command -v node >/dev/null 2>&1; then
  exec node "$project_dir/engine/runner.js"
fi
bundled_node="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node"
if [ -x "$bundled_node" ]; then
  exec "$bundled_node" "$project_dir/engine/runner.js"
fi
printf '%s\n' 'Node.js 20+ is required. Install Node.js, then run this script again.' >&2
exit 1
