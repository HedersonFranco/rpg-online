#!/bin/sh
# Banco e imagens numa cópia só, cifrada antes de sair. Qualquer erro interrompe: sem dump inteiro não há cópia.
set -eu
exec 9>/tmp/trava
flock 9

codigo=0
# Com chave ou endereço errados, o restic insistiria por 15 minutos antes de dizer que falhou.
timeout 60 restic cat config >/dev/null || codigo=$?
if [ "$codigo" -eq 10 ]; then # o destino ainda está vazio
  restic init
elif [ "$codigo" -ne 0 ]; then
  exit "$codigo"
fi
restic unlock # só tira travas abandonadas por um contêiner que morreu

trap 'rm -f /tmp/banco.dump' EXIT
# Sem compressão: o restic comprime e só envia os pedaços que mudaram.
pg_dump --format=custom --compress=0 --file=/tmp/banco.dump
restic backup /tmp/banco.dump /dados/uploads
# Os 30 dias contam da cópia mais nova, não de hoje: depois de um mês parado, a primeira cópia apagaria todas as
# antigas. Por isso as 7 últimas ficam sempre.
restic forget --group-by '' --keep-within 30d --keep-last 7 --prune
restic check

touch /tmp/ultima-copia
if [ -n "${COPIA_AVISO_URL:-}" ]; then
  wget -qO /dev/null "$COPIA_AVISO_URL" || echo 'A cópia está feita, mas o aviso não foi entregue.' >&2
fi
