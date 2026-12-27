#!/bin/sh
# Chamado por deploy/restaurar.sh, com a API e a cópia diária paradas.
set -eu

trap 'rm -f /tmp/banco.dump' EXIT
restic dump "$1" /tmp/banco.dump >/tmp/banco.dump

# Num banco ao lado: o atual só sai quando o outro está inteiro.
novo="${PGDATABASE}_restaurado"
dropdb --if-exists "$novo"
createdb "$novo"
pg_restore --exit-on-error --no-owner --dbname="$novo" /tmp/banco.dump
# Antes da troca, as imagens só se somam às de agora: quem desistir no meio não perde nenhuma.
restic restore "$1:/dados/uploads" --target /dados/uploads
psql --dbname=postgres --set=ON_ERROR_STOP=1 --quiet \
  --command="DROP DATABASE IF EXISTS \"$PGDATABASE\" WITH (FORCE)" \
  --command="ALTER DATABASE \"$novo\" RENAME TO \"$PGDATABASE\""
restic restore "$1:/dados/uploads" --target /dados/uploads --delete
