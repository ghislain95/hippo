#!/usr/bin/env bash
# The repository is public (ADR-0027): the per-machine state of Claude Code (local settings,
# session notes, worktrees) must stay out of git. Fails when one of these paths is not ignored.
#
# The global excludes file is switched off so that only the repository's rules count. The
# clone's .git/info/exclude cannot be switched off: a rule kept there would hide a missing
# .gitignore line locally, never in CI, where the clone is fresh.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/../.."

must_ignore=(
	.claude/settings.local.json
	.claude/passation/2026-01-01-0000-example.md
	.claude/handoff/2026-01-01-0000-example.md
	.claude/worktrees/example/README.md
)

fail=0
for path in "${must_ignore[@]}"; do
	status=0
	git -c core.excludesFile=/dev/null check-ignore -q --no-index "$path" || status=$?
	case "$status" in
	0) ;;
	1)
		echo "FAIL: $path is not ignored by git" >&2
		fail=1
		;;
	*)
		echo "FAIL: git check-ignore failed on $path (exit $status)" >&2
		fail=1
		;;
	esac
done

echo "check-gitignore: ${#must_ignore[@]} paths checked"
exit "$fail"
