#!/bin/sh

set -eu

: "${DIARY_BACKUP_ARCHIVE_DIR:?DIARY_BACKUP_ARCHIVE_DIR is required}"

mkdir -p -- "$DIARY_BACKUP_ARCHIVE_DIR"
archive_dir=$(CDPATH= cd -- "$DIARY_BACKUP_ARCHIVE_DIR" && pwd)

rsync \
  --archive \
  --ignore-existing \
  --include='*.sqlite' \
  --exclude='*' \
  apps:/home/debian/diary-backups/ \
  "$archive_dir/"