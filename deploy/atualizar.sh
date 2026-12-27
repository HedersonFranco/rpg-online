#!/usr/bin/env bash
# Copia os dados, baixa a versão nova, constrói, sobe e confere. Uso: bash deploy/atualizar.sh
set -euo pipefail
cd "$(dirname "$0")"

antes=$(git rev-parse --short HEAD)
como_voltar() {
  docker compose ps -a || true
  docker compose logs --tail 30 migracao api || true
  cat >&2 <<FIM

A ATUALIZAÇÃO FALHOU. Os dados foram copiados antes dela, se o passo da cópia chegou a terminar.
Para voltar ao código de antes:
  git checkout $antes
  docker compose up -d --build --wait
Se a versão nova já tinha mudado o banco e a antiga não funcionar com ele, volte também os dados:
  bash restaurar.sh        (lista as cópias; escolha a que foi feita agora)
Rode tudo dentro de $PWD. Quando a correção sair: git switch main, e rode este script de novo.
FIM
}
trap como_voltar ERR

docker compose exec -T copia copiar
git pull --ff-only
docker compose build
docker compose up -d --wait --wait-timeout 600 --remove-orphans

api=$(docker compose exec -T web printenv API_DOMINIO)
curl -fsS --retry 5 --retry-all-errors --max-time 10 "https://$api/health"
echo
echo "No ar: $antes -> $(git rev-parse --short HEAD)"

# As imagens da versão anterior ficam sem nome e encheriam o disco; só as deste projeto saem.
docker image ls -q --filter dangling=true --filter "label=com.docker.compose.project=${COMPOSE_PROJECT_NAME:-rpg-producao}" | xargs -r docker rmi >/dev/null || true
