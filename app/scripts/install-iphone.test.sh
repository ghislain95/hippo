#!/usr/bin/env bash
# Tests of app/scripts/install-iphone.sh. Run: bash app/scripts/install-iphone.test.sh
#
# Each test makes a small clone of a fake repository in a temporary folder, with the script in it,
# and puts fakes of the Mac's tools first on PATH: no iPhone, Keychain, network nor Xcode is used, so
# that the suite also runs on Linux in the CI. git and node are the real ones.
#
# The fakes read and write $FAKE:
#   devices.json, apps.json, xcode_teams.json  what devicectl and Xcode answer
#   keychain/<name>      the values kept; server_code  the HTTP code of the server (default 200)
#   build_fails, install_fails, bad_signature, no_widget, locked  switch a failure on
#   calls.log            every call, with its arguments; stdin of `security -i` and `curl` apart
set -u
SCRIPT=$(cd "$(dirname "$0")" && pwd)/install-iphone.sh
ROOT=$(mktemp -d)
trap 'rm -rf "$ROOT"' EXIT
TEAM=ABCDE12345
ID=com.ghislain95.hippo.$TEAM
URL=https://hippo.example.ts.net
TOKEN=0123456789abcdef0123456789abcdef
FAILED=0
COUNT=0
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@example.test GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@example.test
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE HIPPO_API_URL HIPPO_API_TOKEN HIPPO_APPLE_TEAM_ID

# --- Fakes -------------------------------------------------------------------------------------

mkdir -p "$ROOT/bin"
fake() { { printf '#!/usr/bin/env bash\nset -u\nprintf "%%s\\n" "%s $*" >>"$FAKE/calls.log"\n' "$1"; cat; } >"$ROOT/bin/$1"; chmod +x "$ROOT/bin/$1"; }

fake xcrun <<'EOS'
out=; for ((i = 1; i <= $#; i++)); do [ "${!i}" = --json-output ] && { j=$((i + 1)); out=${!j}; }; done
case "$2 $3 $4" in
"list devices "*) cp "$FAKE/devices.json" "$out" ;;
"device info apps") [ ! -f "$FAKE/locked" ] && cp "$FAKE/apps.json" "$out" ;;
"device install app") [ ! -f "$FAKE/install_fails" ] ;;
"device process launch") exit 1 ;;
esac
EOS
# A profile is a text file here: its application identifier, then its expiration date.
fake security <<'EOS'
case $1 in
find-generic-password) cat "$FAKE/keychain/$5" 2>/dev/null ;;
-i)
  read -r line
  printf '%s\n' "$line" >>"$FAKE/security.stdin"
  name=$(printf '%s' "$line" | sed -E 's/.* -a ([A-Z_]+) .*/\1/')
  printf '%s' "$line" | sed -E 's/.* -w "(.*)"$/\1/' >"$FAKE/keychain/$name"
  ;;
cms) cat "$4" ;;
esac
EOS
fake plutil <<'EOS'
case "$2" in
IDEProvisioningTeamByIdentifier) cat ;;
Entitlements.application-identifier) sed -n 1p ;;
ExpirationDate) sed -n 2p ;;
CFBundleIdentifier) cat "$6" 2>/dev/null ;;
esac
EOS
fake defaults <<'EOS'
cat "$FAKE/xcode_teams.json"
EOS
fake curl <<'EOS'
cat >>"$FAKE/curl.stdin"
cat "$FAKE/server_code" 2>/dev/null || printf 200
EOS
fake codesign <<'EOS'
[ ! -f "$FAKE/bad_signature" ]
EOS
fake npx <<'EOS'
printf 'team=%s url=%s\n' "${HIPPO_APPLE_TEAM_ID:-}" "$HIPPO_API_URL" >>"$FAKE/prebuild"
EOS
fake npm <<'EOS'
mkdir -p node_modules; cp package-lock.json node_modules/.package-lock.json
EOS
fake xcodebuild <<'EOS'
ls "$HIPPO_PROFILES_DIR" >"$FAKE/profiles_at_build"
[ ! -f "$FAKE/build_fails" ] || { echo "error: No profiles were found"; exit 65; }
app=build/DerivedData/Build/Products/Release-iphoneos/Hippo.app
rm -rf "$app"; mkdir -p "$app/PlugIns/HippoShare.appex" "$app/PlugIns/HippoWidget.appex"
id=com.ghislain95.hippo.$HIPPO_APPLE_TEAM_ID
echo "$id" >"$app/Info.plist"
echo "$id.share" >"$app/PlugIns/HippoShare.appex/Info.plist"
[ -f "$FAKE/no_widget" ] || echo "$id.widget" >"$app/PlugIns/HippoWidget.appex/Info.plist"
printf '%s\n%s\n' "$HIPPO_APPLE_TEAM_ID.$id" 2027-01-06T09:07:32Z >"$app/embedded.mobileprovision"
EOS

# --- Helpers -----------------------------------------------------------------------------------

iphone() { # iphone <udid> <name> <transport> <tunnel state> <reality>
  printf '{"hardwareProperties":{"udid":"%s","deviceType":"iPhone","reality":"%s"},"deviceProperties":{"name":"%s"},"connectionProperties":{"pairingState":"paired","transportType":"%s","tunnelState":"%s"}}' \
    "$1" "$5" "$2" "$3" "$4"
}
devices() { local IFS=,; printf '{"result":{"devices":[%s]}}' "$*" >"$FAKE/devices.json"; }
apps() { local IFS=,; printf '{"result":{"apps":[%s]}}' "$*" >"$FAKE/apps.json"; }
app() { printf '{"bundleIdentifier":"%s"}' "$1"; }

setup() {
  T=$ROOT/$COUNT
  export FAKE=$T/fake HIPPO_PROFILES_DIR=$T/profiles
  mkdir -p "$FAKE/keychain" "$HIPPO_PROFILES_DIR" "$T/seed/app/scripts"
  cp "$SCRIPT" "$T/seed/app/scripts/install-iphone.sh"
  echo lock-1 >"$T/seed/app/package-lock.json"
  printf 'node_modules/\nbuild/\n' >"$T/seed/.gitignore"
  (
    cd "$T/seed" && git init -q -b main && git add . && git commit -qm "chore: one"
    git clone -q --bare . "$T/origin.git" && git clone -q "$T/origin.git" "$T/repo"
  ) 2>/dev/null
  printf '%s' "$URL" >"$FAKE/keychain/HIPPO_API_URL"
  printf '%s' "$TOKEN" >"$FAKE/keychain/HIPPO_API_TOKEN"
  devices "$(iphone OLD ancien wired unavailable physical)" "$(iphone SIM simu sameMachine disconnected simulated)" \
    "$(iphone NEW neuf localNetwork disconnected physical)"
  apps "$(app com.SideStore.SideStore.$TEAM)" "$(app "$ID")"
  echo '{}' >"$FAKE/xcode_teams.json"
  : >"$FAKE/calls.log"
}
push_to_main() { # push_to_main <command run in a clone of origin>
  git clone -q "$T/origin.git" "$T/other" 2>/dev/null
  (cd "$T/other" && eval "$1" && git add . && git commit -qm "feat: two" && git push -q origin main) 2>/dev/null
}
run() { OUT=$(cd "$T/repo" && PATH=$ROOT/bin:$PATH bash app/scripts/install-iphone.sh "$@" 2>&1 </dev/null); CODE=$?; }

ok() { # ok <what> <command...>
  local what=$1
  shift
  "$@" >/dev/null 2>&1 && return 0
  printf 'FAIL %s: %s\n%s\n' "$NAME" "$what" "$(printf '%s\n' "$OUT" | sed 's/^/     | /')"
  FAILED=$((FAILED + 1))
}
no() { ! "$@"; }
says() { grep -qF -- "$1" <<<"$OUT"; }
called() { grep -qF -- "$1" "$FAKE/calls.log"; }
succeeds() { ok "exit 0, not $CODE" [ "$CODE" -eq 0 ]; }
stops_before() { # stops_before <the call that must not happen>
  ok "exit 1, not $CODE" [ "$CODE" -eq 1 ]
  ok "no call of $1" no called "$1"
}
INSTALL="xcrun devicectl device install app"

t() { COUNT=$((COUNT + 1)); NAME=$1; setup; }

# --- Tests -------------------------------------------------------------------------------------

t "installs over the app that is there, on the iPhone in reach"
run
succeeds
ok "right iPhone, right app" grep -qE "^$INSTALL --device NEW /.*/repo/app/build/DerivedData/Build/Products/Release-iphoneos/Hippo.app$" "$FAKE/calls.log"
ok "signed for the team of the installed app" grep -qx "team=$TEAM url=$URL" "$FAKE/prebuild"
ok "says until when" says "6 janvier 2027"
ok "a locked iPhone, which opens nothing, is not a failure" says "Hippo est installé"

t "a plugged iPhone wins over one on the Wi-Fi"
devices "$(iphone WIFI un localNetwork disconnected physical)" "$(iphone USB deux wired connected physical)"
run
succeeds
ok "installs on the plugged one" called "$INSTALL --device USB"

t "no iPhone in reach"
devices "$(iphone OLD ancien wired unavailable physical)"
run
stops_before xcodebuild
ok "says what to do" says "Branche-le au Mac"

t "two iPhones in reach"
devices "$(iphone A un localNetwork connected physical)" "$(iphone B deux localNetwork connected physical)"
run
stops_before xcodebuild
ok "says so" says "Plusieurs iPhone"

t "an iPhone that does not answer is not taken for one without Hippo"
touch "$FAKE/locked"
run
stops_before xcodebuild

t "without Hippo on the iPhone, signs with the free team of Xcode"
apps "$(app com.example.other)"
echo '{"a":[{"teamID":"PAYINGTEAM","isFreeProvisioningTeam":false},{"teamID":"FREETEAM01","isFreeProvisioningTeam":true}]}' >"$FAKE/xcode_teams.json"
run
succeeds
ok "free team" grep -q "team=FREETEAM01" "$FAKE/prebuild"

t "two Hippos on the iPhone"
apps "$(app "$ID")" "$(app com.ghislain95.hippo.ZZZZZ12345)"
run
stops_before xcodebuild

t "builds the latest main, with the script of that version"
push_to_main "sed -i.bak 's/^main \"/echo NEW-SCRIPT; main \"/' app/scripts/install-iphone.sh && rm app/scripts/*.bak"
run
succeeds
ok "on the latest commit" [ "$(git -C "$T/repo" rev-parse HEAD)" = "$(git -C "$T/origin.git" rev-parse main)" ]
ok "the new script took over" says NEW-SCRIPT
ok "names the version" says "feat: two"

t "another branch than main"
git -C "$T/repo" switch -qc feat/other
run
stops_before xcodebuild

t "changes of the app that are not committed"
echo x >"$T/repo/app/draft.ts"
run
stops_before xcodebuild

t "commits that are not on GitHub"
git -C "$T/repo" commit -q --allow-empty -m "feat: local"
run
stops_before xcodebuild

t "--current builds the folder as it is"
git -C "$T/repo" switch -qc feat/other
run --current
succeeds

t "the dependencies are installed when the lock changes, and only then"
run
ok "first run" called "npm ci"
: >"$FAKE/calls.log"
run
ok "same lock" no called "npm ci"
push_to_main "echo lock-2 >app/package-lock.json"
run
ok "new lock" called "npm ci"
: >"$FAKE/calls.log"
echo "a package of a branch" >>"$T/repo/app/node_modules/.package-lock.json"
run
ok "other packages than the lock's" called "npm ci"

t "nothing kept and no terminal: asks to be run once by hand"
rm "$FAKE/keychain/HIPPO_API_TOKEN"
run
stops_before xcodebuild
ok "says so" says "toi-même dans un terminal"

t "a token the server refuses stops the run before the build"
printf 401 >"$FAKE/server_code"
run
stops_before xcodebuild
ok "warns about what is not sent yet" says "À envoyer"

for code in 000 404 500; do
  t "kept values the server did not check ($code) are not installed without a yes"
  printf '%s' "$code" >"$FAKE/server_code"
  run
  stops_before xcodebuild
  ok "says what to do" says "Active Tailscale"
done

t "the token is in no argument and no message"
run
succeeds
ok "not in the arguments" no grep -q "$TOKEN" "$FAKE/calls.log"
ok "not printed" no says "$TOKEN"
ok "not in the files of the build" no grep -rq "$TOKEN" "$T/repo/app/build"
ok "given to curl by its standard input" grep -q "Bearer $TOKEN" "$FAKE/curl.stdin"

t "the 7 days start again: the old profiles of Hippo are set aside, not the others"
for name in "" .share .widget .other; do
  printf '%s\n2026-12-31T00:00:00Z\n' "$TEAM.$ID$name" >"$HIPPO_PROFILES_DIR/p$name.mobileprovision"
done
run
succeeds
ok "only the other one at the build" [ "$(cat "$FAKE/profiles_at_build")" = p.other.mobileprovision ]
ok "the old ones do not come back" [ "$(ls "$HIPPO_PROFILES_DIR")" = p.other.mobileprovision ]

t "a build that fails installs nothing and gives the profiles back"
touch "$FAKE/build_fails"
printf '%s\n2026-12-31T00:00:00Z\n' "$TEAM.$ID" >"$HIPPO_PROFILES_DIR/p.mobileprovision"
run
stops_before "$INSTALL"
ok "shows the error" says "No profiles were found"
ok "profile back" [ -f "$HIPPO_PROFILES_DIR/p.mobileprovision" ]

t "an app without its widget is not installed"
touch "$FAKE/no_widget"
run
stops_before "$INSTALL"

t "an app whose signature is not valid is not installed"
touch "$FAKE/bad_signature"
run
stops_before "$INSTALL"

t "an installation that fails is said"
touch "$FAKE/install_fails"
run
ok "exit 1" [ "$CODE" -eq 1 ]
ok "no success message" no says "Hippo est installé"

t "--build-only installs nothing and reads no kept value"
OUT=$(cd "$T/repo" && HIPPO_API_URL=$URL HIPPO_API_TOKEN=$TOKEN PATH=$ROOT/bin:$PATH \
  bash app/scripts/install-iphone.sh --build-only 2>&1 </dev/null)
CODE=$?
succeeds
ok "no installation" no called "$INSTALL"
ok "no Keychain" no called find-generic-password

t "--build-only still installs nothing when main has moved"
push_to_main "echo x >app/new.ts"
OUT=$(cd "$T/repo" && HIPPO_API_URL=$URL HIPPO_API_TOKEN=$TOKEN PATH=$ROOT/bin:$PATH \
  bash app/scripts/install-iphone.sh --build-only 2>&1 </dev/null)
CODE=$?
succeeds
ok "on the latest commit" says "feat: two"
ok "no installation" no called "$INSTALL"
ok "no Keychain" no called find-generic-password

t "--forget asks again, also when main has moved"
push_to_main "echo x >app/new.ts"
run --forget
stops_before xcodebuild
ok "asks" says "toi-même dans un terminal"

# The questions need a terminal: `script` gives one, on the Mac only, where the script is used.
if [ "$(uname)" = Darwin ]; then
  asked() { # asked <question>: waits for it, 10 s at most
    local i=0
    until grep -q "$1" "$T/out" || [ "$i" -ge 100 ]; do sleep 0.1; i=$((i + 1)); done
    # The question is printed just before the terminal stops echoing.
    sleep 0.2
  }
  # answer <question> <answer> [<question> <answer>...]: runs the script in a terminal.
  answer() {
    : >"$T/out"
    (while [ $# -gt 0 ]; do asked "$1"; printf '%s\n' "$2"; shift 2; done) |
      (cd "$T/repo" && PATH=$ROOT/bin:$PATH script -q /dev/null bash app/scripts/install-iphone.sh >"$T/out" 2>&1)
    OUT=$(cat "$T/out")
  }
  first_run() { # first_run <address> <token>
    rm -f "$FAKE"/keychain/*
    answer Adresse "$1" 'Token (' "$2"
  }

  for address in "$URL" "$URL//" "HTTPS://Hippo.Example.ts.net:443/"; do
    t "the first run keeps the address and the token the server took ($address)"
    first_run "$address" "$TOKEN"
    ok "installed" called "$INSTALL"
    ok "address kept, always in the same writing" [ "$(cat "$FAKE/keychain/HIPPO_API_URL")" = "$URL" ]
    ok "token kept" [ "$(cat "$FAKE/keychain/HIPPO_API_TOKEN")" = "$TOKEN" ]
    ok "token not echoed" no says "$TOKEN"
    ok "warns about what is not sent yet" says "À envoyer"
  done

  t "the first run refuses an address that is not https"
  first_run "http://hippo.example.ts.net" "$TOKEN"
  ok "server not called" no called curl
  ok "nothing kept" [ -z "$(ls "$FAKE/keychain")" ]

  t "the first run refuses a token badly copied"
  first_run "$URL" "too short"
  ok "server not called" no called curl
  ok "nothing kept" [ -z "$(ls "$FAKE/keychain")" ]

  t "kept values not checked: a yes installs"
  printf 000 >"$FAKE/server_code"
  answer 'Continuer quand' oui
  ok "installed" called "$INSTALL"

  t "kept values not checked: a no stops"
  printf 000 >"$FAKE/server_code"
  answer 'Continuer quand' non
  ok "no build" no called xcodebuild

  for code in 401 000; do
    t "the first run keeps nothing when the server answers $code"
    printf '%s' "$code" >"$FAKE/server_code"
    first_run "$URL" "$TOKEN"
    ok "nothing kept" [ -z "$(ls "$FAKE/keychain")" ]
    ok "no build" no called xcodebuild
  done
fi

if [ "$FAILED" -gt 0 ]; then
  echo "install-iphone.test: $FAILED checks failed, $COUNT tests."
  exit 1
fi
echo "install-iphone.test: $COUNT tests passed."
