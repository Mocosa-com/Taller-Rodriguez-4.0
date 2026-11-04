#!/bin/sh
# Respaldo diario de PostgreSQL. Uso (desde la carpeta del proyecto en el VPS):
#   sh scripts/backup.sh
# Programado con cron (todos los días a las 2:30 a.m.):
#   30 2 * * * cd /opt/taller-rodriguez && sh scripts/backup.sh >> backups/backup.log 2>&1
# Copie la carpeta backups/ fuera del VPS con regularidad (rclone, scp, etc.).
set -eu

cd "$(dirname "$0")/.."
KEEP_DAYS="${KEEP_DAYS:-14}"
mkdir -p backups
FILE="backups/taller-$(date +%Y%m%d-%H%M%S).dump"

docker compose -f docker-compose.prod.yml --env-file .env.production exec -T postgres \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --no-owner' > "$FILE"

# Un respaldo vacío o corrupto no debe reemplazar a los buenos.
if [ ! -s "$FILE" ]; then
  echo "$(date) ERROR: respaldo vacío $FILE" >&2
  rm -f "$FILE"
  exit 1
fi
chmod 600 "$FILE"
find backups -name 'taller-*.dump' -type f -mtime +"$KEEP_DAYS" -delete
echo "$(date) OK: $FILE ($(du -h "$FILE" | cut -f1))"

# Restaurar (¡reemplaza los datos actuales!):
#   docker compose -f docker-compose.prod.yml --env-file .env.production exec -T postgres \
#     sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner' < backups/ARCHIVO.dump
