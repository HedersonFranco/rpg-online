FROM restic/restic:0.20.0
# Mesma versão principal do Postgres do compose.yml.
RUN apk add --no-cache postgresql16-client && install -d -o 1000 -g 1000 /dados/uploads
COPY --chmod=755 copiar.sh /usr/local/bin/copiar
COPY --chmod=755 restaurar.sh /usr/local/bin/restaurar
# O mesmo usuário da API, dono das imagens.
USER 1000:1000
ENTRYPOINT []
CMD ["sh", "-c", "while :; do if copiar; then sleep 86400; else echo 'A CÓPIA FALHOU. Nova tentativa em 1 hora.' >&2; sleep 3600; fi; done"]
# Sem cópia boa nas últimas 26 horas, o "docker compose ps" mostra "unhealthy".
HEALTHCHECK --interval=1m --start-period=10m CMD find /tmp/ultima-copia -mmin -1560 | grep -q .
