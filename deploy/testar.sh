#!/usr/bin/env bash
# Sobe o conjunto inteiro com valores de mentira e confere site, API, vídeo e a ida e volta da cópia.
# Roda igual aqui (Git Bash) e no CI: bash deploy/testar.sh. No fim, apaga só o que criou.
set -euo pipefail
cd "$(dirname "$0")"

export MSYS_NO_PATHCONV=1 # o Git Bash trocaria /dados por C:/...
export COMPOSE_PROJECT_NAME=rpg-teste-producao COMPOSE_PATH_SEPARATOR=, COMPOSE_FILE=compose.yml,compose.teste.yml
export COMPOSE_ENV_FILES=.env.example # nunca o .env de verdade
export SITE_DOMINIO=site.localhost:8443 API_DOMINIO=api.localhost:8443 TURN_DOMINIO=turn.localhost SERVIDOR_IP=11.22.33.1
export POSTGRES_PASSWORD=senha-de-mentira JWT_SECRET=segredo-de-mentira-so-para-o-teste-00001
export TURN_SECRET=segredo-de-mentira-so-para-o-teste-00002 COPIA_SENHA=senha-de-mentira-da-copia
export COPIA_DESTINO=s3:http://s3:9000/copias COPIA_S3_ID=id-de-mentira COPIA_S3_CHAVE=chave-de-mentira

SITE=https://$SITE_DOMINIO API=https://$API_DOMINIO
tmp=$(mktemp -d ./.teste.XXXXXX) # aqui dentro: o curl do Windows não entende /dev/null nem /tmp

terminar() {
  codigo=$?
  trap - EXIT
  if [ "$codigo" -ne 0 ]; then
    echo "FALHOU. Estado dos serviços:" >&2
    docker compose ps -a >&2 || true
    docker compose logs --tail 40 >&2 || true
  fi
  rm -rf "$tmp"
  docker compose down --volumes --rmi local --remove-orphans >/dev/null 2>&1 || true
  exit "$codigo"
}
trap terminar EXIT

ok() { echo "ok: $1"; }
falha() { echo "ERRO: $1" >&2; exit 1; }
pedir() { curl -ksS --max-time 30 "$@"; }
status() { pedir -o "$tmp/lixo" -w '%{http_code}' "$@"; }
campo() { sed -n "s/.*\"$1\":\"\([^\"]*\)\".*/\1/p"; } # o último campo com esse nome no JSON
tem() { grep -qiF -- "$2" <<<"$1" || falha "faltou \"$2\" em: $1"; }
copias() { docker compose exec -T copia restic snapshots --json | grep -o '"short_id"' | wc -l; }

echo "== variáveis obrigatórias"
for v in SITE_DOMINIO API_DOMINIO TURN_DOMINIO SERVIDOR_IP POSTGRES_PASSWORD JWT_SECRET TURN_SECRET COPIA_SENHA COPIA_DESTINO COPIA_S3_ID COPIA_S3_CHAVE; do
  if erro=$(env "$v=" docker compose config --quiet 2>&1); then falha "sem $v, o compose subiria"; fi
  tem "$erro" "$v"
done
ok "a falta de qualquer uma barra, com o nome dela"

echo "== subir"
docker compose build --quiet
docker compose up -d --wait --wait-timeout 240
ok "migrations e seed, API saudável e primeira cópia feita"

echo "== site e API pelo proxy"
tem "$(pedir --retry 10 --retry-all-errors "$API/health")" '"status":"ok"'
cabecalhos=$(pedir -D - -o "$tmp/index.html" "$SITE/")
for c in "content-security-policy: default-src 'none'" "connect-src $API wss://$API_DOMINIO" 'strict-transport-security: max-age=' \
  'x-content-type-options: nosniff' 'permissions-policy: camera=(self)' 'referrer-policy: same-origin' 'cache-control: no-cache'; do
  tem "$cabecalhos" "$c"
done
grep -qi '^server:' <<<"$cabecalhos" && falha "o cabeçalho Server está exposto"
pedir "$SITE/convite/qualquer" | cmp - "$tmp/index.html" || falha "rota do React não devolve o index.html"
js=$(grep -o '/assets/[^"]*\.js' "$tmp/index.html" | head -1)
cabecalhos=$(pedir -D - -o "$tmp/lixo" -H 'Accept-Encoding: gzip' "$SITE$js")
tem "$cabecalhos" 'immutable'
tem "$cabecalhos" 'content-encoding: gzip'
[ "$(status "$SITE/assets/sumiu.js")" = 404 ] || falha "arquivo inexistente em /assets não é 404"
tem "$(curl -sSI http://site.localhost:8480/)" "location: $SITE/"
head -c 12000000 /dev/zero >"$tmp/grande"
[ "$(status -H 'Content-Type: application/octet-stream' --data-binary "@$tmp/grande" "$API/auth/login")" = 413 ] || falha "corpo de 12 MB não foi recusado"
docker compose ps --format '{{.Ports}}' postgres api | grep -q -- '->' && falha "o banco ou a API têm porta publicada"
ok "HTTPS, redirecionamento, cabeçalhos, compressão, cache e limite de corpo"

echo "== dados de exemplo"
json=(-H 'Content-Type: application/json')
conta='{"nome":"Marta","email":"marta@teste.local","senha":"Senha-de-teste-1"}'
token=$(pedir "${json[@]}" -d "$conta" "$API/auth/cadastro" | campo token)
[ -n "$token" ] || falha "cadastro não devolveu token"
auth=(-H "Authorization: Bearer $token")
sala=$(pedir "${auth[@]}" "${json[@]}" -d '{"nome":"Mesa","sistema":"ORDEM_PARANORMAL_1"}' "$API/salas" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
imagem=$(pedir "${auth[@]}" -F nome=Mapa -F imagem=@../frontend/public/apresentacao/etapa-mapa.jpg "$API/salas/$sala/mapas" | campo imagemUrl)
[ -n "$imagem" ] || falha "o mapa não subiu"
pedir "$API$imagem" | cmp - ../frontend/public/apresentacao/etapa-mapa.jpg || falha "a imagem servida é diferente da enviada"
ok "conta, mesa e mapa"

echo "== vídeo por TURN"
rtc=$(pedir "${auth[@]}" "$API/rtc/config")
usuario=$(campo username <<<"$rtc") senha=$(campo credential <<<"$rtc")
turn() { # sai com erro se a mensagem não for e voltar
  docker run --rm --network "${COMPOSE_PROJECT_NAME}_publica" --entrypoint timeout coturn/coturn:4.19.2-alpine \
    5 turnutils_uclient -c -n 3 -u "$usuario" "$@" 11.22.33.1 2>&1
}
turn -w "$senha" -e 11.22.33.20 >/dev/null || falha "a credencial da API não passou no coturn (UDP)"
turn -t -w "$senha" -e 11.22.33.20 >/dev/null || falha "a credencial da API não passou no coturn (TCP)"
# -y: os dois lados são clientes do coturn, como duas pessoas que só têm vídeo por ele.
turn -y -w "$senha" >/dev/null || falha "dois participantes repassados não se alcançam"
turn -w senha-errada -e 11.22.33.20 >/dev/null && falha "o coturn aceitou senha errada"
for ip in 127.0.0.1 10.0.0.1 172.17.0.1 192.168.0.1 169.254.169.254 100.100.100.200; do
  tem "$(turn -w "$senha" -e "$ip" || true)" 'error 403'
done
for ip in ::1 ::ffff:127.0.0.1 fd00:ec2::254 2600::1; do
  tem "$(turn -x -w "$senha" -e "$ip" || true)" 'error 403'
done
ok "credencial da API aceita; senha errada e endereços internos recusados"

echo "== cópia e restauração"
docker compose exec -T copia copiar >/dev/null 2>&1 || falha "a cópia não terminou"
id=$(docker compose exec -T copia restic snapshots --json --latest 1 | grep -o '"short_id":"[^"]*"' | tail -1 | cut -d'"' -f4)
antes=$(copias)
docker compose exec -T -e PGPASSWORD=errada copia copiar >/dev/null 2>&1 && falha "dump que falhou passou por cópia boa"
[ "$(copias)" = "$antes" ] || falha "dump que falhou criou uma cópia"

[ "$(status -X DELETE "${auth[@]}" "${json[@]}" -d '{"senha":"Senha-de-teste-1"}' "$API/auth/me")" = 204 ] || falha "a conta não foi apagada"
[ "$(status "$API$imagem")" = 404 ] || falha "a imagem devia ter sumido"
tem "$(echo não | bash restaurar.sh "$id" 2>&1 || true)" 'Nada mudou.'
echo RESTAURAR | bash restaurar.sh "$id" >"$tmp/restauracao" 2>&1 || { cat "$tmp/restauracao"; falha "a restauração falhou"; }

entrou=$(pedir "${json[@]}" -d '{"email":"marta@teste.local","senha":"Senha-de-teste-1"}' "$API/auth/login" | campo token)
[ -n "$entrou" ] || falha "a conta não voltou"
tem "$(pedir -H "Authorization: Bearer $entrou" "$API/salas/$sala/mapas")" "$imagem"
pedir "$API$imagem" | cmp - ../frontend/public/apresentacao/etapa-mapa.jpg || falha "a imagem não voltou igual"

# Cópias antigas não somem quando a rotina volta depois de mais de um mês parada.
docker compose exec -T copia sh -c 'echo x >/tmp/x && restic backup --quiet --time "2020-01-01 00:00:00" /tmp/x' >/dev/null
docker compose exec -T copia copiar >/dev/null 2>&1 || falha "a cópia depois da antiga não terminou"
docker compose exec -T copia restic snapshots --json | grep -q '"time":"2020-01-01' || falha "a primeira cópia nova apagou a antiga"
ok "conta, mesa e imagem apagadas voltaram; dump com erro não virou cópia"

echo "TUDO CERTO"
