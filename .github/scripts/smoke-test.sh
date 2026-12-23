#!/usr/bin/env bash
# Usage: smoke-test.sh <image>
set -euo pipefail

image=$1
name="patchy-smoke-$$"
work=$(mktemp -d)

cleanup() {
  status=$?
  [ "$status" -eq 0 ] || docker logs "$name" 2>&1 || true
  docker rm -f "$name" >/dev/null 2>&1 || true
  rm -rf "$work"
  exit "$status"
}
trap cleanup EXIT

check() {
  printf '%s\n' "- $1"
  shift
  "$@" || { echo "::error::smoke test failed: $*"; exit 1; }
}
status_is() { [ "$(curl -s -o /dev/null -w '%{http_code}' -A smoke "$2")" = "$1" ]; }
field() { sed -n "s/.*\"$1\":\"\([^\"]*\)\".*/\1/p" "$work/upload.json"; }

docker run -d --name "$name" -p 127.0.0.1::8080 "$image" >/dev/null
base="http://$(docker port "$name" 8080/tcp | head -n1)"

for _ in $(seq 1 60); do
  curl -fsS "$base/-/healthz" >/dev/null 2>&1 && break
  sleep 0.5
done
check "health check" curl -fsS -o /dev/null "$base/-/healthz"
check "ffmpeg runs" docker exec "$name" ffmpeg -version >/dev/null

curl -fsS -A smoke "$base/" >"$work/index.html"
assets=$(grep -o '/-/assets/[^"]*' "$work/index.html" | sort -u)
check "index lists assets" test -n "$assets"
for asset in $assets; do
  check "asset $asset" status_is 200 "$base$asset"
done

script=$(grep -o '/-/assets/js[^"]*script\.js[^"]*' "$work/index.html")
curl -fsS "$base$script" >"$work/script.js"
check "script is bundled" test "$(grep -c 'from"\./' "$work/script.js")" -eq 0

printf 'hello patchy\n' >"$work/hello.txt"
curl -fsS -F "file=@$work/hello.txt" "$base/-/upload" >"$work/upload.json"
id=$(field id)
check "upload returns an id" test -n "$id"
curl -fsS "$base/-/file/$id" >"$work/download.txt"
check "download matches" cmp "$work/hello.txt" "$work/download.txt"
check "file page" status_is 200 "$base/$id"
check "delete" status_is 200 "$base/-/delete?key=$(field deleteKey)"
check "file page is gone" status_is 404 "$base/$id"

echo "smoke test passed: $image"
