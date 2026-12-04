#!/usr/bin/env bash
# Runs every browser test file against the throwaway app (make test-e2e).
#
# Every file runs, even after one fails, so one failure no longer hides the rest.
# A file that fails is run once more from a clean start. If the second run passes,
# the file is reported as FLAKY (the run still passes); if it fails again, FAILED.
# The summary at the end lists each file's result; FLAKY lines are worth recording
# in HANDOFF.md "Known flakes".
#
# Usage: tests/run_e2e.sh BASE_URL
set -u
BASE="${1:-http://localhost:8000}"
passed=(); flaky=(); failed=()

reset() { python tests/reset_db.py >/dev/null; }

# The look, rail, modules, pane, phone, canvas, tracker and kits files use the
# account that tests/e2e.py has just made, so their clean start is an empty
# database plus one e2e.py run.
account() { reset && XO_KIT=wa python tests/e2e.py "$BASE" >/dev/null 2>&1; }

# run LABEL SETUP COMMAND...: SETUP runs before each attempt ("reset", "account" or "none").
run() {
  local label="$1" setup="$2"; shift 2
  local attempt
  for attempt in 1 2; do
    if [ "$attempt" = 2 ]; then
      echo "RETRY: $label"
      [ "$setup" = none ] && setup=account
    fi
    case "$setup" in
      reset) reset ;;
      account) [ "$attempt" = 2 ] && account ;;
    esac
    if "$@"; then
      if [ "$attempt" = 1 ]; then passed+=("$label"); else flaky+=("$label"); echo "FLAKY: $label (failed once, passed on retry)"; fi
      return 0
    fi
  done
  failed+=("$label")
  echo "FAILED: $label (failed twice)"
}

for kit in xo daisy wa ribbon; do
  run "e2e.py ($kit)" reset env XO_KIT="$kit" python tests/e2e.py "$BASE"
done
# These follow the wa run of e2e.py above and use its account.
for f in e2e_look e2e_rail e2e_modules e2e_pane e2e_phone e2e_canvas e2e_tracker e2e_kits e2e_r e2e_r_tasks e2e_r_diary e2e_r_notes e2e_r_shell e2e_r_settings e2e_r_tracker e2e_r_canvas e2e_r_layout e2e_r_grid; do
  run "$f.py" account python "tests/$f.py" "$BASE"
done
for f in e2e_tasks e2e_extras e2e_checkin e2e_ai; do
  run "$f.py" reset python "tests/$f.py" "$BASE"
done
for kit in xo daisy wa ribbon; do
  run "e2e_data.py ($kit)" reset env XO_KIT="$kit" python tests/e2e_data.py "$BASE"
done

echo
echo "e2e summary: ${#passed[@]} passed, ${#flaky[@]} flaky, ${#failed[@]} failed"
for x in "${flaky[@]}"; do echo "  FLAKY  $x"; done
for x in "${failed[@]}"; do echo "  FAILED $x"; done
[ "${#failed[@]}" = 0 ]
