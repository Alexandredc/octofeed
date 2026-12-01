#!/usr/bin/env bash
# Installs Octofeed and the `octofeed` command.
#   From a clone:      bash scripts/install.sh
#   From anywhere:     curl -fsSL https://raw.githubusercontent.com/Alexandredc/octofeed/main/scripts/install.sh | bash
# Environment: OCTOFEED_HOME (where to clone, default ~/.octofeed), OCTOFEED_BIN_DIR (default ~/.local/bin).
set -euo pipefail

REPO_URL="https://github.com/Alexandredc/octofeed.git"
BIN_DIR="${OCTOFEED_BIN_DIR:-$HOME/.local/bin}"

say() { printf '\033[1;34m›\033[0m %s\n' "$*"; }
die() { printf '\033[1;31moctofeed:\033[0m %s\n' "$*" >&2; exit 1; }

# Inside a clone already? Otherwise clone (or update) it in OCTOFEED_HOME.
script_dir="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || true)"
if [ -n "$script_dir" ] && [ -f "$script_dir/../package.json" ] && grep -q '"name": "octofeed"' "$script_dir/../package.json"; then
  root="$(cd "$script_dir/.." && pwd)"
else
  root="${OCTOFEED_HOME:-$HOME/.octofeed}"
  command -v git >/dev/null 2>&1 || die "git is required"
  if [ -d "$root/.git" ]; then
    say "Updating $root"
    git -C "$root" pull --ff-only
  else
    say "Cloning Octofeed into $root"
    git clone --depth 1 "$REPO_URL" "$root"
  fi
fi
cd "$root"

# Node.js 22.18+ runs the TypeScript scripts directly.
command -v node >/dev/null 2>&1 || die "Node.js 22.18 or later is required: https://nodejs.org"
node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>22||(a===22&&b>=18)?0:1)' \
  || die "Node.js 22.18 or later is required (found $(node -v))"

say "Installing dependencies and preparing the database"
bash scripts/setup.sh

say "Building"
pnpm run --silent build

say "Installing the octofeed command in $BIN_DIR"
mkdir -p "$BIN_DIR"
chmod +x bin/octofeed.mjs
ln -sf "$root/bin/octofeed.mjs" "$BIN_DIR/octofeed"

if ! command -v claude >/dev/null 2>&1 && ! command -v codex >/dev/null 2>&1; then
  say "Neither the claude nor the codex CLI was found: install and sign in to one of them for the AI summaries."
fi

case ":$PATH:" in
  *":$BIN_DIR:"*) say "Done. Run: octofeed" ;;
  *)
    say "Done. $BIN_DIR is not in your PATH yet; add this line to your shell profile (~/.zshrc or ~/.bashrc):"
    printf '    export PATH="%s:$PATH"\n' "$BIN_DIR"
    say "Then run: octofeed"
    ;;
esac
