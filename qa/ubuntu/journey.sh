#!/usr/bin/env bash
set -Eeuo pipefail
harness="$(cd "$(dirname "$0")" && pwd)"
fixture="$1"
export LANG=C.UTF-8 LC_ALL=C.UTF-8 NO_AT_BRIDGE=0
export LIBGL_ALWAYS_SOFTWARE=1 GALLIUM_DRIVER=softpipe
export PATH=/usr/bin:/bin
unset INTRO_REPO_ROOT
work="$RUNNER_TEMP/intro-ubuntu-home"
test ! -e "$work"
mkdir -p "$work"/{Downloads,runtime} "$RUNNER_TEMP/intro-verified-downloads"
chmod 700 "$work/runtime"
export HOME="$work" XDG_DATA_HOME="$work/.local/share" XDG_CONFIG_HOME="$work/.config" XDG_CACHE_HOME="$work/.cache" XDG_RUNTIME_DIR="$work/runtime"
# Portal services launched by this disposable bus must inherit the actual Xvfb display.
dbus-update-activation-environment DISPLAY HOME XDG_DATA_HOME XDG_CONFIG_HOME XDG_CACHE_HOME XDG_RUNTIME_DIR
if [[ -n ${XAUTHORITY:-} ]]; then dbus-update-activation-environment XAUTHORITY; fi
mkdir -p "$XDG_CONFIG_HOME"
printf 'XDG_DOWNLOAD_DIR="$HOME/Downloads"\n' > "$XDG_CONFIG_HOME/user-dirs.dirs"
ax() { /usr/bin/python3 "$harness/ax.py" "$@"; }
hit() { ax click "$1" --role 'push button|toggle button|link|form|check box'; sleep .3; }
look() { ax contains '.*' "$1" --secs 25; }
listener() { ss -ltnp 'sport = :4317' | tail -n +2; }
app=/usr/bin/intro
runtime="$XDG_DATA_HOME/app.intro.desktop/runtime/bun/bun"
cleanup() {
  if [[ -n "${pid:-}" ]] && kill -0 "$pid" 2>/dev/null; then kill "$pid" || :; fi
  kill "$wm" 2>/dev/null || :
}
openbox >/tmp/intro-qa-wm.log 2>&1 &
wm=$!
trap cleanup EXIT
trap 'ax list . | tail -n 120 || :; tail -n 30 "$RUNNER_TEMP/intro-native.log" || :' ERR
start() {
  test -z "$(listener)"
  local began now owner health
  began=$(date +%s%3N)
  "$app" > "$RUNNER_TEMP/intro-native.log" 2>&1 &
  pid=$!
  ax wait '^(Manual comparison|Open studio|Your applications)$' --secs 120
  now=$(date +%s%3N)
  echo "Studio visible after $((now-began))ms"
  owner="$(listener)"
  [[ "$owner" == *"127.0.0.1:4317"* && "$owner" != *"0.0.0.0:4317"* ]]
  child=$(sed -n 's/.*pid=\([0-9]*\).*/\1/p' <<< "$owner")
  test -n "$child"
  test "$(readlink "/proc/$child/exe")" = "$runtime"
  health=$(curl -fsS -D - -o /dev/null "http://127.0.0.1:4317/api/studio/health?challenge=$(printf 'a%.0s' {1..64})")
  grep -Eq '^HTTP/[^ ]+ 204' <<< "$health"
  grep -Eiq '^x-intro-studio-proof: [0-9a-f]{64}' <<< "$health"
  test "$(curl -sS -o /dev/null -w '%{http_code}' -H 'Origin: https://foreign.invalid' http://127.0.0.1:4317/api/sync)" = 403
  echo "Cached, owned runtime and foreign origin denial verified."
}
stop() {
  local wid
  wid=$(xdotool search --onlyvisible --name '^Intro' | tail -1)
  xdotool windowactivate --sync "$wid"
  xdotool key Alt+F4
  for _ in $(seq 1 25); do
    if ! kill -0 "$pid" 2>/dev/null && test -z "$(listener)"; then break; fi
    sleep 1
  done
  ! kill -0 "$pid" 2>/dev/null
  test -z "$(listener)"
  wait "$pid"
  echo 'Native GUI and child terminated normally.'
}
edit() {
  ax wait "^$1 draft$" --role 'entry|text|embedded'
  ax append "^$1 draft$" "$2" --role 'entry|text|embedded'
  ax contains "^$1 draft$" "$2" --role 'entry|text|embedded'
  # WebKitGTK may expose the status paragraph as text rather than its name.
  # Status is diagnostic; only the actual reopened draft proves persistence.
  if ! ax contains '.*' 'Saved on this device' --secs 8; then
    echo 'Saved-state label not exposed through accessibility; checking durable reopen.'
    ax list 'save|retry|status' || :
  fi
  ax absent '^Retry save$' --role 'push button'
  sleep 2
}
download() {
  local kind="$1" fmt="$2"
  local ext="${fmt,,}" saved="$RUNNER_TEMP/intro-verified-downloads/$kind.${fmt,,}"
  # Empty native download directory for each export; keep prior outputs separate.
  test -z "$(find "$HOME/Downloads" -maxdepth 1 -type f -print -quit)"
  # At a wide viewport both draft panes can be visible. Select the requested
  # document's export button, not the first duplicate PDF/DOCX label.
  local count index=0
  count="$(ax names "^$fmt$" --role '^push button$' | grep -c . || :)"
  [[ "$count" == 1 || "$count" == 2 ]]
  if [[ "$kind" == letter && "$count" == 2 ]]; then index=1; fi
  ax click "^$fmt$" --role '^push button$' --index "$index"
  for _ in $(seq 1 60); do
    shopt -s nullglob
    files=("$HOME/Downloads/"*."$ext")
    if [[ ${#files[@]} == 1 && -s "${files[0]}" ]]; then
      sleep 1
      mv "${files[0]}" "$saved"
      echo "Native $kind $fmt obtained."
      return
    fi
    sleep .5
  done
  echo "Native download missing: $kind $fmt"; return 1
}
test ! -e "$runtime"
start
hit '^Manual comparison$'
hit '^Enter studio$'
hit '^Profile$'
# Actual GTK/WebKit file chooser; no pasted or preloaded substitute.
ax click '^Choose file' --role 'push button|file chooser|button|form'
ax wait '^(Open|Choose File to Upload|Open File|Select File)$' --role 'dialog|frame|window|file chooser' --secs 15
# The chooser is a separate GTK native window (not an HTML dialog).
chooser=$(xdotool search --onlyvisible --name '^(Select File|Open|Choose File to Upload|Open File)$' | tail -1)
xdotool windowactivate --sync "$chooser"
xdotool key ctrl+l
sleep .3
xdotool type --clearmodifiers -- "$fixture"
xdotool key Return
sleep .7
# GTK may require a second Enter to activate the selected file.
if ax wait '^(Open|Choose File to Upload|Open File|Select File)$' --role 'dialog|frame|window|file chooser' --secs 2; then xdotool key Return; fi
look 'Ana Example'
look 'Blue Workshop'
look '12 to 4 minutes'
echo 'Actual PDF import and role proof verified.'
hit '^(Work: )?Applications$'
hit '^New application$|^Start an application$|^Create application$'
posting=$'Job title: Platform Engineer\nCompany: Sample Data Cooperative\nRequirements\nTypeScript\nKubernetes'
ax fill 'Job description \(paste fallback\)' "$posting" --role 'entry|text|embedded'
# Verify the UI actually received each newline before parsing; never let a
# corrupted harness fixture masquerade as a product mapping failure.
test "$(ax text 'Job description \(paste fallback\)' --role 'entry|text|embedded')" = "$posting"
echo 'Native multiline job text verified.'
hit '^Next$'
# WebKitGTK includes the text inside the output label in its checkbox name.
ax click '^CV( CV A CV tailored to the posting, using your history\.)?$' --role '^check box$'
ax click '^(Cover letter( Cover letter A one-page letter from your profile and this job\.)?|Letter)$' --role '^check box$'
sleep .3
hit '^Continue$'
hit '^English$'
hit '^Create application$'
if ax wait '^Review Fit$' --role 'push button' --secs 4; then hit '^Review Fit$'; fi
ax wait 'TypeScript: Supported'
ax wait 'Kubernetes: Not found in profile'
ax absent '^Generate CV$' --role 'push button'
# Complete every pending Fit row. Only explicitly supported rows may be confirmed.
for _ in $(seq 1 30); do
  rows="$(ax names '^Review decision:' --role 'combo box')"; row="${rows%%$'\n'*}"
  [[ -n "$row" ]] || break
  term="${row#Review decision: }"
  pattern="$(python3 -c 'import re,sys; print("^Review decision: "+re.escape(sys.argv[1])+"$")' "$term")"
  status="$(python3 -c 'import re,sys; print("^"+re.escape(sys.argv[1])+": Supported$")' "$term")"
  if ax wait "$status" --secs 1; then choice=supported; else choice=gap; fi
  ax choose "$pattern" "$choice" --role 'combo box'
  ax enabled '^Confirm decision$' --role 'push button'
  # Choose the enabled confirm button, not disabled neighbors.
  ax click '^Confirm decision$' --role 'push button'
  sleep .4
done
ax absent '^Review decision:' --role 'combo box'
hit '^Complete Fit review$'
hit '^Generate CV$'
look '12 to 4 minutes'
edit CV 'Experience reviewed.'
hit '^Generate letter$'
edit Letter 'Application reviewed.'
stop
start
# Reopening may land on the welcome screen; wait for the actual saved application.
if ax wait '^Open studio$' --role 'link|form' --secs 3; then
  hit '^Open studio$'
  if ! ax wait 'Platform Engineer' --role 'link|form' --secs 5; then
    hit '^Open studio$'
  fi
fi
hit 'Platform Engineer'
if ax wait '^Draft$' --role 'push button|toggle button' --secs 3; then hit '^Draft$'; fi
ax contains '^CV draft$' 'Experience reviewed.' --role 'entry|text|embedded'
echo 'Reopened CV edit verified.'
download cv PDF
download cv DOCX
if ax wait '^Cover letter$' --role 'push button|toggle button' --secs 3; then hit '^Cover letter$'; fi
ax contains '^Letter draft$' 'Application reviewed.' --role 'entry|text|embedded'
echo 'Reopened letter edit verified.'
download letter PDF
download letter DOCX
stop
