FROM node:24.24.0-alpine3.25 AS build
WORKDIR /app
# O motor de migrations do Prisma é escolhido pelo OpenSSL presente na instalação.
RUN apk add --no-cache openssl
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24.24.0-alpine3.25
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache openssl && install -d -o node -g node /dados/uploads
# src/ vai junto: o seed e scripts/redefinir-senha.ts importam dele (rodam pelo tsx).
COPY --from=build /app ./
USER node
EXPOSE 3333
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s CMD wget -qO /dev/null http://127.0.0.1:3333/health
CMD ["node", "dist/server.js"]
