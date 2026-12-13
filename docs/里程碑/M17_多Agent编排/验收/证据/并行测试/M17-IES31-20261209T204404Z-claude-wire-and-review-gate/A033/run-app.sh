#!/bin/bash
set -u
umask 077
root=/private/tmp/willyou-a033-review.50krW9IJ
app_exit=0
for scenario in "${@:-BLOCKED FAIL}"; do
  if [[ "$scenario" != BLOCKED && "$scenario" != FAIL ]]; then exit 2; fi
  /usr/bin/env -i PATH=/opt/homebrew/bin:/usr/bin:/bin HOME="$root/home" TMPDIR="$root/tmp" LANG=en_US.UTF-8 WY_A033_RUN=isolated-only     /opt/homebrew/bin/node "$root/driver.mjs" --execute "$scenario" > "$root/evidence/actual-$scenario.log" 2>&1
  scenario_exit=$?
  printf '%s\n' "$scenario_exit" > "$root/evidence/actual-$scenario.exit"
  if [[ "$scenario_exit" != 0 ]]; then app_exit=1; fi
  cat "$root/evidence/actual-$scenario.log"
  if /usr/bin/grep -q 'cleanupError' "$root/evidence/result-$scenario.json" 2>/dev/null; then exit 1; fi
done
exit "$app_exit"
