#!/usr/bin/env bash
# Installs the latest Hippo of main on the iPhone, from the Mac, signed by Xcode with the free Apple
# account: the way in when SideStore cannot sign in to Apple (docs/runbook-ios.md, section 3).
#
#   make install-iphone
#
# It updates main, builds the app with its share extension and its widget, and installs it over the
# app that is there, under the same identifier, so that its data stays. The free account signs for
# 7 days: every run asks Apple for new profiles, so that the 7 days start again.
#
# The address and the token of the server are asked once, checked with the server, then kept in the
# Keychain of the Mac. They are never printed, and never given as an argument of a command, which any
# process could read. The messages are in French: they are for Ghislain.
#
# Options, for app/scripts/install-iphone.sh:
#   --current     build the code of this folder as it is, without updating main
#   --build-only  build and sign with HIPPO_API_URL and HIPPO_API_TOKEN, and install nothing
#   --forget      ask for the address and the token again
set -euo pipefail

BASE_ID=com.ghislain95.hippo
KEYCHAIN_SERVICE=hippo-install-iphone
PROFILES=${HIPPO_PROFILES_DIR:-$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles}
TOKEN_RULE='^[A-Za-z0-9._~+/=-]{32,}$'
URL_RULE='^https://[a-z0-9.-]+(:[0-9]+)?$'
TEAM_RULE='^[A-Z0-9]{10}$'

say() { printf '\n▸ %s\n' "$*"; }
die() {
  printf '\n✗ %s\n' "$1" >&2
  shift
  [ $# -eq 0 ] || printf '  %s\n' "$@" >&2
  exit 1
}

# --- Leaving -----------------------------------------------------------------------------------

WORK=
SIGNED=no
TERMINAL=
# The profiles set aside come back when nothing replaced them: another try then starts from the
# same place.
leave() {
  local profile
  # Ctrl-C while the token is typed would leave a terminal that shows nothing.
  [ -z "$TERMINAL" ] || stty "$TERMINAL" 2>/dev/null || true
  [ -n "$WORK" ] || return 0
  if [ "$SIGNED" = no ]; then
    for profile in "$WORK"/profiles/*.mobileprovision; do
      [ ! -f "$profile" ] || mv -n "$profile" "$PROFILES/"
    done
  fi
  rm -rf "$WORK"
  WORK=
}
trap leave EXIT

# --- The iPhone --------------------------------------------------------------------------------

# One line per iPhone in reach (cable or same Wi-Fi), the plugged ones first: udid, transport, name.
reachable_iphones() {
  xcrun devicectl list devices --json-output "$WORK/devices.json" >/dev/null 2>&1 || return 1
  node -e '
    const { devices } = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).result;
    devices
      .filter((d) => d.hardwareProperties.reality === "physical")
      .filter((d) => d.hardwareProperties.deviceType === "iPhone")
      .filter((d) => d.connectionProperties.pairingState === "paired")
      .filter((d) => d.connectionProperties.tunnelState !== "unavailable")
      .map((d) => [d.connectionProperties.transportType === "wired" ? "wired" : "wifi", d])
      .sort(([a], [b]) => (a === b ? 0 : a === "wired" ? -1 : 1))
      .forEach(([how, d]) =>
        console.log([d.hardwareProperties.udid, how, d.deviceProperties.name].join("\t")));
  ' "$WORK/devices.json"
}

find_iphone() {
  local list wired
  list=$(reachable_iphones) || die "Impossible de lister les iPhone." "Ouvre Xcode une fois, puis relance."
  [ -n "$list" ] || die "Aucun iPhone trouvé." \
    "Branche-le au Mac, déverrouille-le, touche « Se fier » s'il le demande, puis relance."
  wired=$(printf '%s\n' "$list" | awk -F '\t' '$2 == "wired"')
  [ -z "$wired" ] || list=$wired
  [ "$(printf '%s\n' "$list" | wc -l)" -eq 1 ] || die "Plusieurs iPhone trouvés." \
    "Branche seulement celui où installer Hippo, puis relance."
  UDID=$(printf '%s\n' "$list" | cut -f 1)
  IPHONE=$(printf '%s\n' "$list" | cut -f 3)
}

# The team at the end of the identifier of the Hippo already there: signed by another one, the app
# would be a second Hippo, without the data of the first.
installed_team() {
  xcrun devicectl device info apps --device "$UDID" --json-output "$WORK/apps.json" >/dev/null 2>&1 ||
    return 1
  node -e '
    const { apps } = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).result;
    const teams = apps
      .map((app) => app.bundleIdentifier)
      .filter((id) => id.startsWith(`${process.argv[2]}.`))
      .map((id) => id.slice(process.argv[2].length + 1));
    if (teams.length > 0) console.log(teams.join("\n"));
  ' "$WORK/apps.json" "$BASE_ID"
}

# The free teams of the Apple accounts of Xcode.
xcode_teams() {
  defaults export com.apple.dt.Xcode - 2>/dev/null |
    plutil -extract IDEProvisioningTeamByIdentifier json -o - - 2>/dev/null |
    node -e '
      let teams = {};
      try { teams = JSON.parse(require("fs").readFileSync(0, "utf8")); } catch {}
      const free = Object.values(teams).flat().filter((team) => team.isFreeProvisioningTeam);
      new Set(free.map((team) => team.teamID)).forEach((id) => console.log(id));
    '
}

find_team() {
  TEAM=$(installed_team) ||
    die "L'iPhone « $IPHONE » ne répond pas." "Déverrouille-le, branche-le, puis relance."
  [ -n "$TEAM" ] || TEAM=$(xcode_teams)
  [ -n "$TEAM" ] || die "Aucun compte Apple dans Xcode." \
    "Xcode › Réglages › Comptes : ajoute ton identifiant Apple, puis relance."
  [[ $TEAM =~ $TEAM_RULE ]] || die "Je ne sais pas avec quelle équipe Apple signer." \
    "Trouvé : $(printf '%s' "$TEAM" | tr '\n' ' ')"
}

# --- The latest main ---------------------------------------------------------------------------

update_main() {
  local before
  [ "$(git symbolic-ref --quiet --short HEAD || true)" = main ] ||
    die "Ce dossier n'est pas sur main." "Reviens sur main (git switch main), puis relance."
  [ -z "$(git status --porcelain -- app)" ] ||
    die "Le dossier app/ contient des modifications pas encore enregistrées." \
      "Je m'arrête pour ne pas les installer sans le dire : git status -- app"
  before=$(git rev-parse HEAD)
  git pull --quiet --ff-only origin main ||
    die "Impossible de récupérer la dernière version de main." \
      "Pas d'Internet, ou un fichier modifié dans ce dossier gêne la mise à jour (message ci-dessus)."
  [ "$(git rev-parse HEAD)" = "$(git rev-parse FETCH_HEAD)" ] ||
    die "Ce dossier a des commits qui ne sont pas dans main sur GitHub."
  # The pull may have changed this very script: the new one takes over.
  if [ "$(git rev-parse HEAD)" != "$before" ]; then
    leave
    exec app/scripts/install-iphone.sh --current ${FORGET:+--forget} ${BUILD_ONLY:+--build-only}
  fi
}

# --- The address and the token -----------------------------------------------------------------

kept() { security find-generic-password -s "$KEYCHAIN_SERVICE" -a "$1" -w 2>/dev/null || true; }

# Through the standard input of `security`: an argument would show in the list of processes. Both
# values match a rule without quote, space nor backslash.
keep() {
  printf 'add-generic-password -U -s %s -a %s -w "%s"\n' "$KEYCHAIN_SERVICE" "$1" "$2" |
    security -i >/dev/null 2>&1 && [ "$(kept "$1")" = "$2" ]
}

# What the server answers to this address and this token: an HTTP code, 000 out of reach.
server_answer() {
  printf 'header = "Authorization: Bearer %s"\n' "$HIPPO_API_TOKEN" |
    curl --silent --max-time 15 --output /dev/null --write-out '%{http_code}' --config - \
      "$HIPPO_API_URL/api/categories" || true
}

ask_server() {
  [ -t 0 ] || die "L'adresse et le token de Hippo ne sont pas encore enregistrés sur ce Mac." \
    "Lance « make install-iphone » toi-même dans un terminal, une fois."
  say "Une seule fois : l'adresse et le token de Hippo"
  echo "  Avant de répondre, ouvre Hippo : rien ne doit attendre dans « À envoyer »."
  echo "  Si l'adresse ou le token change, ce qui attend encore serait perdu."
  echo "  Hippo ne s'ouvre plus ? Donne la même adresse et le même token qu'avant : rien ne se perd."
  TERMINAL=$(stty -g)
  printf '  Adresse du serveur (https://hippo.….ts.net) : '
  read -r HIPPO_API_URL
  printf '  Token (« Hippo NAS — API_TOKEN », rien ne s'\''affiche) : '
  read -rs HIPPO_API_TOKEN
  printf '\n'
  # The app forgets what waits when the text of the address changes, even for the same server: always
  # the same writing.
  HIPPO_API_URL=$(printf '%s' "$HIPPO_API_URL" | tr -d '[:space:]' | tr '[:upper:]' '[:lower:]' |
    sed -E 's,/+$,,; s,:443$,,')
}

# Without the answer of the server, the kept token may be an old one, and the app would drop what
# waits in it: Ghislain decides.
confirm_unchecked() {
  local answer
  [ -t 0 ] || die "$1" "Active Tailscale sur le Mac, puis relance."
  printf '\n  %s\n' "$1"
  echo "  Le mieux : active Tailscale sur le Mac, puis relance."
  echo "  Si le token a changé depuis, ce qui attend dans « À envoyer » serait perdu."
  printf '  Continuer quand même ? (oui / non) '
  read -r answer
  [ "$answer" = oui ] || die "Arrêté. Rien n'a changé sur l'iPhone."
}

find_server() {
  local new=no code
  HIPPO_API_URL=
  HIPPO_API_TOKEN=
  if [ -z "$FORGET" ]; then
    HIPPO_API_URL=$(kept HIPPO_API_URL)
    HIPPO_API_TOKEN=$(kept HIPPO_API_TOKEN)
  fi
  if [ -z "$HIPPO_API_URL" ] || [ -z "$HIPPO_API_TOKEN" ]; then
    new=yes
    ask_server
  fi
  [[ $HIPPO_API_URL =~ $URL_RULE ]] || die "L'adresse doit être de la forme https://hippo.….ts.net."
  [[ $HIPPO_API_TOKEN =~ $TOKEN_RULE ]] || die "Le token est mal copié : 32 caractères au moins, sans espace."

  # Another address or token makes the app drop what it has not sent yet (RG-06, RG-102): nothing is
  # built with values the server did not just take, unless Ghislain says so.
  code=$(server_answer)
  case $code in
    200) ;;
    401 | 403)
      [ "$new" = yes ] && die "Le serveur refuse ce token." "Copie-le de nouveau, puis relance."
      die "Le serveur refuse le token enregistré : il a sans doute changé." \
        "Dans Hippo, s'il s'ouvre encore, note d'abord ce qui attend dans « À envoyer » : ce sera perdu." \
        "Puis lance : app/scripts/install-iphone.sh --forget"
      ;;
    *)
      [ "$new" = yes ] && die "Le serveur ne répond pas comme prévu ($code) : je ne peux pas vérifier l'adresse et le token." \
        "Active Tailscale sur le Mac, vérifie l'adresse, puis relance."
      confirm_unchecked "Le serveur ne répond pas comme prévu ($code) : je ne peux pas vérifier le token enregistré."
      ;;
  esac
  if [ "$new" = yes ]; then
    keep HIPPO_API_URL "$HIPPO_API_URL" && keep HIPPO_API_TOKEN "$HIPPO_API_TOKEN" ||
      die "Le trousseau du Mac refuse d'enregistrer l'adresse et le token."
  fi
  export HIPPO_API_URL HIPPO_API_TOKEN
}

# --- The build ---------------------------------------------------------------------------------

# The lock of the app, and the one npm keeps of what is really installed: `npm install` on a branch
# changes the second, even once back on main.
locks() { cat app/package-lock.json app/node_modules/.package-lock.json 2>/dev/null; }

install_dependencies() {
  locks | cmp -s - app/node_modules/.hippo-locks && return 0
  say "Mise à jour des dépendances"
  (cd app && npm ci --no-fund --no-audit --loglevel=error)
  locks >app/node_modules/.hippo-locks
}

profile_value() {
  security cms -D -i "$1" 2>/dev/null | plutil -extract "$2" raw -o - - 2>/dev/null || true
}

# Xcode signs with a profile it already has as long as it is valid: a second run in the week would
# give an app that stops on the same day as the first.
set_old_profiles_aside() {
  local profile
  mkdir -p "$WORK/profiles"
  for profile in "$PROFILES"/*.mobileprovision; do
    [ -f "$profile" ] || continue
    case $(profile_value "$profile" Entitlements.application-identifier) in
      "$TEAM.$BUNDLE_ID" | "$TEAM.$BUNDLE_ID.share" | "$TEAM.$BUNDLE_ID.widget")
        mv "$profile" "$WORK/profiles/"
        ;;
    esac
  done
}

build() {
  local log=$PWD/app/build/install-iphone.log
  export HIPPO_APPLE_TEAM_ID=$TEAM
  # CocoaPods refuses a terminal that is not in UTF-8.
  export LANG="${LANG:-en_US.UTF-8}"
  # prebuild --clean only rewrites the git-ignored ios/ folder: no need to check the git status.
  export EXPO_NO_GIT_STATUS=1
  mkdir -p app/build
  set_old_profiles_aside
  (
    cd app
    npx --no-install expo prebuild --clean --platform ios &&
      xcodebuild -workspace ios/Hippo.xcworkspace -scheme Hippo -configuration Release \
        -destination "id=$UDID" -destination-timeout 60 -derivedDataPath build/DerivedData \
        -allowProvisioningUpdates -allowProvisioningDeviceRegistration -quiet build
  ) >"$log" 2>&1 || {
    grep -E 'error:|Error:' "$log" | sort -u | head -n 8 >&2 || true
    die "La construction a échoué. Rien n'a changé sur l'iPhone." "Détails : $log"
  }
}

check_app() {
  local bundle id
  for bundle in ":$BUNDLE_ID" "/PlugIns/HippoShare.appex:$BUNDLE_ID.share" \
    "/PlugIns/HippoWidget.appex:$BUNDLE_ID.widget"; do
    id=$(plutil -extract CFBundleIdentifier raw -o - "$APP${bundle%%:*}/Info.plist" 2>/dev/null || true)
    [ "$id" = "${bundle#*:}" ] ||
      die "L'appli construite n'est pas complète (${bundle#*:}). Rien n'a changé sur l'iPhone."
  done
  codesign --verify --deep --strict "$APP" 2>/dev/null ||
    die "La signature de l'appli n'est pas valable. Rien n'a changé sur l'iPhone."
  SIGNED=yes
  EXPIRES=$(profile_value "$APP/embedded.mobileprovision" ExpirationDate)
  EXPIRES=$(node -e '
    const date = new Date(process.argv[1]);
    if (!Number.isNaN(date.getTime()))
      console.log(date.toLocaleString("fr-FR", { dateStyle: "full", timeStyle: "short" }));
  ' "$EXPIRES")
}

# --- The whole run -----------------------------------------------------------------------------

# In a function, so that bash has read the whole file before the pull changes it.
main() {
  local current=no
  FORGET=
  BUILD_ONLY=
  while [ $# -gt 0 ]; do
    case $1 in
      --current) current=yes ;;
      --build-only) BUILD_ONLY=yes ;;
      --forget) FORGET=yes ;;
      *) die "Option inconnue : $1" ;;
    esac
    shift
  done
  cd "$(dirname "$0")/../.."
  WORK=$(mktemp -d)

  find_iphone
  say "iPhone : $IPHONE"
  if [ "$current" = no ]; then
    say "Récupération de la dernière version de main"
    update_main
  fi
  echo "  Version : $(git log -1 --format='%h, %s')"
  find_team
  BUNDLE_ID=$BASE_ID.$TEAM
  if [ -z "$BUILD_ONLY" ]; then find_server; fi
  install_dependencies

  say "Construction et signature (quelques minutes, plus longtemps la première fois)"
  build
  APP=$PWD/app/build/DerivedData/Build/Products/Release-iphoneos/Hippo.app
  check_app
  if [ -n "$BUILD_ONLY" ]; then
    say "Construite et signée, pas installée : $APP"
    echo "  Valable jusqu'au ${EXPIRES:-?}."
    return 0
  fi

  say "Installation sur $IPHONE"
  xcrun devicectl device install app --device "$UDID" "$APP" >"$WORK/install.log" 2>&1 || {
    tail -n 5 "$WORK/install.log" >&2
    die "L'installation a échoué." "Déverrouille l'iPhone, garde-le branché, puis relance."
  }
  # A locked iPhone refuses to open an app: the installation is done all the same.
  xcrun devicectl device process launch --device "$UDID" "$BUNDLE_ID" >/dev/null 2>&1 || true
  printf '\n✓ Hippo est installé. Il marche jusqu'\''au %s.\n' "${EXPIRES:-?}"
  echo "  À refaire avant cette date : make install-iphone"
}

main "$@"
exit
