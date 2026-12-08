#!/bin/bash
# Disposable native HTTP qualification. No published ports or production data.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
fixtures="$here/../fixtures/chatroom-office"
work=$(mktemp -d)
tag="chatroom-office-service-qualification:${GITHUB_RUN_ID:-local}-${GITHUB_RUN_ATTEMPT:-1}-$$"
cid=""
cleanup() {
  if [ -n "$cid" ]; then docker rm -f "$cid" >/dev/null 2>&1 || true; fi
  docker image rm "$tag" >/dev/null 2>&1 || true
  rm -rf -- "$work"
}
trap cleanup EXIT
export GOTOOLCHAIN=local GO111MODULE=off
go test -race -v "$here/service.go" "$here/service_test.go"
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -o "$work/chatroom-office-service" "$here/service.go"
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go test -tags nativecontainer -c -o "$work/native-service-test" "$here/service_native_test.go"
# Copy only the existing public test inputs into a disposable fixture root.
mkdir "$work/fixtures"
for fixture in word.doc sheet.xls slides.ppt rich.rtf; do
  cp "$fixtures/$fixture" "$work/fixtures/"
done
bash "$here/prepare-encrypted-fixtures.sh" "$work/fixtures"
cp "$here/Dockerfile" "$here/convert-legacy-office.sh" "$work/"
docker build --platform linux/amd64 -t "$tag" "$work"
cid=$(docker run --detach --platform linux/amd64 --network none --read-only \
  --tmpfs /tmp:rw,size=512m,mode=1777 --cpus 2 --memory 2g --pids-limit 128 \
  --mount "type=bind,src=$work/fixtures,dst=/fixtures,readonly" \
  --mount "type=bind,src=$work/native-service-test,dst=/native-service-test,readonly" \
  "$tag")
docker exec "$cid" /native-service-test -test.v -test.timeout=4m
