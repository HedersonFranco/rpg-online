# Módulo rtc

Entrega ao cliente a lista de servidores ICE (STUN/TURN) do WebRTC. A rota fica em `rtc.routes.ts` e a credencial do TURN em `credencialTurn.ts` (função pura) — sem controller nem service.

## Rotas

Montado em `/rtc` (`server.ts`).

| Método | Caminho | Quem pode | O que faz |
|---|---|---|---|
| GET | `/rtc/config` | autenticado | Devolve `{ iceServers, turnConfigurado }`. |

## Regras

- STUN: com `TURN_URL`, o próprio coturn (host e porta da primeira URL), para o IP de ninguém ir a terceiros; sem ela, o público `stun:stun.l.google.com:19302`.
- Se `TURN_URL` estiver no ambiente (uma ou mais URLs separadas por vírgula), acrescenta um servidor TURN com `urls` em lista e uma credencial da pessoa que pediu, válida por 24 h.
- A credencial segue o `use-auth-secret` do coturn: usuário `<vencimento unix>:<id do usuário>`, senha `base64(HMAC-SHA1(TURN_SECRET, usuário))`. `TURN_SECRET` é igual ao `static-auth-secret` do coturn e nunca sai do servidor.
- `TURN_URL` malformada, ou sem `TURN_SECRET` de pelo menos 32 caracteres: o servidor não sobe e diz por quê.
- A resposta leva `Cache-Control: no-store`.
- `turnConfigurado` é `true` só quando `TURN_URL` existe.
- A sinalização do PeerJS (`/peerjs`) não está neste módulo; é montada direto em `server.ts`.
- Nenhum evento em tempo real.

## Dependências

- `middlewares/auth.ts` — `autenticar` na rota (`401` sem token válido).
- `lib/ambiente.ts` — `lerTurn`, que lê `TURN_URL` e `TURN_SECRET`.

## Testes

`credencialTurn.test.ts` (senha comparada com o `openssl`), `lib/ambiente.test.ts` (variáveis) e `testes/producao.test.ts` (a rota no servidor de verdade).
