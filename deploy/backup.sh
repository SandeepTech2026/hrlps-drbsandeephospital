#!/bin/sh
# Nightly database backup. Runs inside the "backup" container.
# Files land in deploy/backups on the server and are kept for KEEP_DAYS days.
#
# A backup that stays on the same server does not protect you if the server
# itself is lost. Copy these files to another place regularly (see README).

KEEP_DAYS="${KEEP_DAYS:-14}"

while true; do
  stamp="$(date +%Y-%m-%d_%H%M)"
  target="/backups/hrlps_${stamp}.dump"
  if pg_dump -h db -U hrlps -d hrlps -Fc -f "${target}.tmp"; then
    mv "${target}.tmp" "${target}"
    echo "backup written: ${target}"
  else
    rm -f "${target}.tmp"
    echo "BACKUP FAILED at ${stamp}" >&2
  fi
  find /backups -name 'hrlps_*.dump' -mtime "+${KEEP_DAYS}" -delete
  sleep 86400
done
