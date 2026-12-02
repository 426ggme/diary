#!/bin/sh

set -eu

: "${DIARY_BACKUP_DIR:?DIARY_BACKUP_DIR is required}"

backup_timestamp=$(date -u +%Y-%m-%dT%H-%M-%SZ)
backup_filename="diary-$backup_timestamp.sqlite"
temporary_filename=".$backup_filename.tmp"

project_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)

mkdir -p -- "$DIARY_BACKUP_DIR"
backup_dir=$(CDPATH= cd -- "$DIARY_BACKUP_DIR" && pwd)

temporary_path="$backup_dir/$temporary_filename"
backup_path="$backup_dir/$backup_filename"

cd -- "$project_dir"

cleanup() {
  rm -f -- "$temporary_path"
}

trap cleanup EXIT
trap 'exit 1' HUP INT TERM

docker compose run \
  --rm \
  --no-deps \
  --user "$(id -u):$(id -g)" \
  --volume "$backup_dir:/backup" \
  api \
  node apps/api/dist/backup.js "/backup/$temporary_filename"

mv -- "$temporary_path" "$backup_path"

printf 'Backup created: %s\n' "$backup_path"
