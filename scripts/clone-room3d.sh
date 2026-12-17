#!/usr/bin/env bash
# Clone the exact 3D patient-room release Rohy is built and tested against.
#
# Authentication deliberately uses a one-shot HTTP header instead of putting
# the token in the remote URL. Git would persist a credential-bearing URL in
# .git/config, and Docker copies this source tree into the runtime image.
# The header reaches git through the GIT_CONFIG_COUNT/KEY/VALUE environment
# (git >= 2.31) rather than `-c http.extraHeader=…` on the command line: argv
# is readable by every process on the build host (`ps`, /proc/<pid>/cmdline),
# the environment of a child process is not.
set -euo pipefail

script_dir="$(cd "$(dirname "$0")" && pwd)"
contract="$script_dir/room3d-version.json"
destination="${1:-}"

if [[ -z "$destination" ]]; then
    echo "usage: $0 <destination>" >&2
    exit 2
fi

ref="$(node -e "const c=require(process.argv[1]); process.stdout.write(c.ref)" "$contract")"
expected_version="$(node -e "const c=require(process.argv[1]); process.stdout.write(c.version)" "$contract")"
repo="https://github.com/mohsaqr/3D.git"

# Idempotent, so installers (deploy/local-install.sh, deploy/bootstrap.sh) and
# people re-running the README can call it unconditionally: the pinned version
# already in place is success. Anything else at the destination is left alone
# and reported. It may be a developer's own checkout, and deleting it is not
# this script's decision.
if [[ -e "$destination" ]]; then
    present_version=""
    if [[ -f "$destination/package.json" ]]; then
        present_version="$(node -e "try { process.stdout.write(String(require(process.argv[1]).version || '')) } catch { }" "$(cd "$destination" && pwd)/package.json")"
    fi
    if [[ "$present_version" == "$expected_version" && -f "$destination/src/main.js" ]]; then
        echo "clone-room3d: rohy-3d-patient-room $expected_version already installed at $destination"
        exit 0
    fi
    echo "clone-room3d: $destination exists but is not rohy-3d-patient-room $expected_version (found: ${present_version:-no readable package.json})." >&2
    echo "clone-room3d: move it aside and re-run:  mv '$destination' '$destination.old' && bash $0 '$destination'" >&2
    exit 1
fi

if [[ -n "${ROOM3D_GIT_TOKEN:-}" ]]; then
    basic_auth="$(printf 'x-access-token:%s' "$ROOM3D_GIT_TOKEN" | base64 | tr -d '\r\n')"
    GIT_CONFIG_COUNT=1 \
    GIT_CONFIG_KEY_0=http.extraHeader \
    GIT_CONFIG_VALUE_0="Authorization: Basic $basic_auth" \
        git clone --depth 1 --branch "$ref" "$repo" "$destination"
    unset basic_auth
else
    git clone --depth 1 --branch "$ref" "$repo" "$destination"
fi

actual_version="$(node -e "const p=require(process.argv[1]); process.stdout.write(p.version)" "$destination/package.json")"
if [[ "$actual_version" != "$expected_version" ]]; then
    echo "clone-room3d: $ref contains package version $actual_version; expected $expected_version" >&2
    exit 1
fi

# Rohy needs package sources, not repository metadata. Besides shrinking the
# image, this guarantees a future authentication change cannot ship a remote
# URL, credential helper, or other Git-local state to operators.
rm -rf "$destination/.git"
echo "clone-room3d: installed rohy-3d-patient-room $actual_version ($ref)"
