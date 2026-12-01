#!/usr/bin/env bash
# Prepares a fresh checkout or Orca worktree: dependencies, .env, local database.
# Safe to run several times.
set -euo pipefail

cd "$(dirname "$0")/.."

required_node_major=22
node_major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
if [ "$node_major" -lt "$required_node_major" ]; then
  echo "setup: Node.js >= ${required_node_major} is required (found: $(node -v 2>/dev/null || echo none))" >&2
  exit 1
fi

if [ ! -f package.json ]; then
  echo "setup: no package.json yet, nothing to install"
  exit 0
fi

if ! command -v pnpm >/dev/null 2>&1; then
  echo "setup: pnpm not found, enabling it through corepack"
  corepack enable pnpm
fi

if [ -f pnpm-lock.yaml ]; then
  pnpm install --frozen-lockfile
else
  pnpm install
fi

# .env normally comes from the primary checkout through .worktreeinclude.
if [ ! -f .env ] && [ -f .env.example ]; then
  cp .env.example .env
  echo "setup: created .env from .env.example, fill in the secrets"
fi

# Each worktree gets its own SQLite file: apply migrations and seed demo data.
mkdir -p data
pnpm run --if-present db:setup

echo "setup: done"
