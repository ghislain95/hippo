#!/usr/bin/env bash
# Tests of check-ci-parity.sh on small Makefile and workflow fixtures.
set -euo pipefail

script="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/check-ci-parity.sh"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

cat >"$tmp/Makefile" <<'EOF'
.PHONY: check
check: check-app check-docs ## Run every check the CI runs

check-app: lint-app test-app ## Lint and test the app
lint-app: ## Lint
test-app: ## Test
check-docs: ## Links
doctor-app: ## Expo configuration
doctor-app-versions: ## Expo versions
check-docs := doctor-app
EOF

pass=0
fail=0
expect() {
	local name=$1 want=$2 workflow=$3 got=0
	printf '%s\n' "$workflow" >"$tmp/ci.yml"
	"$script" "$tmp/Makefile" "$tmp/ci.yml" 2>/dev/null || got=$?
	if [ "$got" -eq "$want" ]; then
		pass=$((pass + 1))
	else
		echo "FAIL: $name (exit $got, want $want)" >&2
		fail=$((fail + 1))
	fi
}

expect "nested prerequisite is reached" 0 '      - run: make test-app'
expect "direct prerequisite is reached" 0 '        run: make check-docs'
expect "check itself is reached" 0 '        run: make check'
expect "allowed CI-only target passes" 0 '        run: make doctor-app-versions'
expect "target outside check fails" 1 '        run: make doctor-app'
expect "one missing target among reached ones fails" 1 "$(printf '%s\n' '        run: make lint-app' '        run: make doctor-app')"
expect "multi-line run block is ignored" 0 "$(printf '%s\n' '        run: |' '          make doctor-app')"
# The fixture's "check-docs := doctor-app" is a variable, not a rule: it adds no prerequisite.
expect "variable named like a target adds no prerequisite" 1 '        run: make doctor-app'

got=0
"$script" "$tmp/Makefile" "$tmp/absent.yml" 2>/dev/null || got=$?
if [ "$got" -eq 2 ]; then pass=$((pass + 1)); else
	echo "FAIL: missing workflow file (exit $got, want 2)" >&2
	fail=$((fail + 1))
fi

echo "check-ci-parity: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
