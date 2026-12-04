#!/usr/bin/env bash
# Fail when a CI job runs a make target that `make check` does not reach.
#
# `make check` is meant to run what the CI runs (ADR-0030, docs/dev/workflow.md). The CI calls
# make targets one by one; this script reads every `run: make <target>` of the workflows and
# checks that the target is `check` itself or one of its prerequisites, followed recursively in
# the Makefile. A target left out on purpose goes in ALLOWED_CI_ONLY, with the reason.
#
# Limits. Workflow side, only steps of the form `run: make <target>` are read, first target only:
# a multi-line `run: |` block, a quoted command or `cd x && make y` goes unchecked. CI checks that
# do not call make (gitleaks, lychee actions, inline guards) are out of scope. Makefile side, a
# rule continued with `\` or with several targets is not followed: its prerequisites show up as
# "not reached", a loud false positive.
#
# Usage: check-ci-parity.sh [Makefile] [workflow.yml...]
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
makefile=${1:-$root/Makefile}
shift || true
if [ "$#" -eq 0 ]; then
	shopt -s nullglob
	set -- "$root"/.github/workflows/*.yml "$root"/.github/workflows/*.yaml
	shopt -u nullglob
fi
for file in "$makefile" "$@"; do
	if [ ! -f "$file" ]; then
		echo "check-ci-parity: missing file: $file" >&2
		exit 2
	fi
done
if [ "$#" -eq 0 ]; then
	echo "check-ci-parity: no workflow found" >&2
	exit 2
fi

# doctor-app-versions depends on the versions Expo publishes that day, not on the code: the CI
# runs it only on a pull request that changes the app dependencies (docs/dev/workflow.md,
# "Dépendances").
ALLOWED_CI_ONLY=" doctor-app-versions "

# Prerequisites of a rule line "target: dep1 dep2 ## help", one target per line.
prerequisites() {
	awk -v t="$1" '
		$0 ~ "^" t ":([^=:]|$)" {
			sub(/##.*/, "")
			sub("^" t ":", "")
			n = split($0, deps, /[ \t]+/)
			for (i = 1; i <= n; i++) if (deps[i] != "") print deps[i]
		}
	' "$makefile"
}

# Every target reached from `check`, as " a b c ".
reached=" check "
queue=(check)
while [ "${#queue[@]}" -gt 0 ]; do
	current=${queue[0]}
	queue=("${queue[@]:1}")
	while IFS= read -r dep; do
		[ -n "$dep" ] || continue
		case "$reached" in
		*" $dep "*) ;;
		*)
			reached+="$dep "
			queue+=("$dep")
			;;
		esac
	done < <(prerequisites "$current")
done

missing=0
while IFS= read -r target; do
	case "$reached$ALLOWED_CI_ONLY" in
	*" $target "*) ;;
	*)
		echo "check-ci-parity: the CI runs 'make $target', but 'make check' does not reach it" >&2
		missing=1
		;;
	esac
done < <(sed -nE 's/^[[:space:]]*(-[[:space:]]+)?run:[[:space:]]*make[[:space:]]+([A-Za-z0-9_-]+).*/\2/p' "$@" | sort -u)

exit "$missing"
