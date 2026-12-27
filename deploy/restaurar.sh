#!/usr/bin/env bash
# Volta o banco e as imagens para uma cópia. Sem argumento, lista as cópias.
#   bash deploy/restaurar.sh            bash deploy/restaurar.sh 1a2b3c4d
set -euo pipefail
cd "$(dirname "$0")"

if [ $# -ne 1 ]; then
  docker compose run --rm --no-deps copia restic snapshots
  echo "Para voltar a uma delas: bash deploy/restaurar.sh ID"
  exit
fi

docker compose run --rm --no-deps -T copia restic snapshots "$1" </dev/null # senão ele engole a resposta abaixo
echo "O banco e as imagens voltam a ser os dessa cópia. Tudo o que mudou depois dela some."
echo "Para guardar antes o estado de agora: docker compose exec copia copiar"
read -rp "Digite RESTAURAR para continuar: " resposta
[ "$resposta" = RESTAURAR ] || { echo "Nada mudou."; exit 1; }

trap 'echo "A restauração FALHOU; a API e a cópia diária estão paradas. Com o erro acima resolvido, rode de novo. Para desistir e só religar: docker compose up -d" >&2' ERR
# A cópia diária também para: no meio da troca, guardaria o banco de um momento com as imagens de outro.
docker compose stop api copia
docker compose up -d --wait postgres
docker compose run --rm --no-deps copia restaurar "$1"
docker compose up -d --wait
echo "Restaurado."
