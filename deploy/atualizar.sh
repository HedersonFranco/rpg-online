#!/usr/bin/env bash
# Copia os dados, baixa a versão nova, constrói, sobe e confere. Uso: bash deploy/atualizar.sh
set -euo pipefail
cd "$(dirname "$0")"

# A versão que está mesmo no ar. Depois de uma tentativa que falhou, o Git já está na versão quebrada.
antes=$(cat .no-ar 2>/dev/null || git rev-parse --short HEAD)
como_voltar() {
  docker compose ps -a || true
  docker compose logs --tail 30 migracao api || true
  cat >&2 <<FIM

A ATUALIZAÇÃO FALHOU. Os dados foram copiados antes dela, se o passo da cópia chegou a terminar.
Para voltar ao código de antes:
  git checkout $antes
  docker compose up -d --build --wait
Se ainda assim não subir, ou se aparecer P3009 ou P3018 acima (a mudança no banco falhou), volte também os dados,
já com o código de antes:
  bash restaurar.sh        (lista as cópias; escolha a última feita ANTES da primeira tentativa que falhou,
                            ou a que foi feita agora, se esta foi a primeira)
Rode tudo dentro de $PWD. Quando a correção sair: git switch main, e rode este script de novo.
FIM
}
trap como_voltar ERR

docker compose exec -T copia copiar
git pull --ff-only
docker compose build
docker compose up -d --wait --wait-timeout 600 --remove-orphans
docker compose restart coturn # o compose não percebe mudança no turnserver.conf

api=$(docker compose exec -T web printenv API_DOMINIO)
curl -fsS --retry 5 --retry-all-errors --max-time 10 "https://$api/health"
echo
echo "No ar: $antes -> $(git rev-parse --short HEAD)"
git rev-parse --short HEAD >.no-ar

# As imagens da versão anterior ficam sem nome e encheriam o disco; só as deste projeto saem.
docker image ls -q --filter dangling=true --filter "label=com.docker.compose.project=${COMPOSE_PROJECT_NAME:-rpg-producao}" | xargs -r docker rmi >/dev/null || true
