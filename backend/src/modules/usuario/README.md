# Módulo usuario

Cadastro, login, identificação do usuário autenticado, troca e recuperação de senha e exclusão da conta. Emite o JWT usado por todas as outras rotas e pelo socket.

## Rotas

Montado em `/auth` (`server.ts`).

| Método | Caminho | Quem pode | O que faz |
|---|---|---|---|
| POST | `/auth/cadastro` | qualquer um (rate limit) | Cria usuário e devolve `{ usuario, token }` (201). `400` para nome vazio ou longo demais, email inválido, senha curta ou fora do checklist, ou email já cadastrado. |
| POST | `/auth/login` | qualquer um (rate limit) | Devolve `{ usuario, token }`. `401` para email ou senha inválidos. |
| GET | `/auth/me` | autenticado | Devolve `{ id, nome, email }` do dono do token. `401` se a conta foi apagada ou a senha mudou. |
| POST | `/auth/esqueci-senha` | qualquer um (rate limit) | Com `{ email }`, manda o link por email. Sempre `{ ok: true }` (200), exista ou não a conta. `400` email malformado; `503` em produção sem SMTP. |
| POST | `/auth/redefinir-senha` | quem tem o link (rate limit) | Com `{ token, senhaNova }`, troca a senha (204). `400` link inválido, vencido ou já usado, ou senha fora do checklist (não gasta o link). |
| PATCH | `/auth/me/senha` | autenticado (rate limit) | Troca a senha com `{ senhaAtual, senhaNova }` e devolve `{ token }` (200): as outras sessões caem. `400` para senha atual errada ou nova fora do checklist. |
| DELETE | `/auth/me` | autenticado (rate limit) | Apaga a conta com `{ senha }` (204). `400` para senha errada; `409` se algo mudou durante o pedido (é só repetir). |

## Regras

- Nome obrigatório (após `trim`), no máximo 60 caracteres; email validado por regex simples, no máximo 254; senha com 8 a 72 bytes (acima disso o bcrypt ignoraria o final da senha). Senha ou campo de tipo errado → 400, nunca 500.
- Checklist clássico da senha (`faltasNaSenha`): uma letra maiúscula, uma minúscula, um número e um símbolo — símbolo é qualquer caractere fora de letra, acento combinado ou número (espaço conta). O `400` diz o que falta ("A senha precisa de uma letra maiúscula e um número"). Escolhido em 21/10/2026 no lugar da linha NIST/OWASP (só tamanho + bloquear senhas comuns). Vale só para senha nova, no cadastro, na troca e no link do email (`validarSenhaNova`): o login não confere o checklist, e contas antigas seguem entrando. As telas de cadastro e de conta (`CampoSenhaNova.tsx`) mostram as mesmas regras enquanto a pessoa digita.
- Email é guardado e buscado em minúsculas, sem espaços (`normalizarEmail`) — no cadastro e no login. `Joao@x.com` e `joao@x.com` são a mesma conta.
- Email duplicado (em qualquer caixa) é rejeitado com `400` ("Email já cadastrado").
- Senha guardada só como hash bcrypt (`bcryptjs`, 10 rounds) em `senha_hash`.
- Login com email inexistente ou senha errada dá a mesma mensagem genérica (`401`), para não revelar se o email existe.
- A resposta nunca inclui `senha_hash` — só `id`, `nome`, `email` (`paraPublico`).
- Token assinado com `{ usuarioId, sessao }`, expira em 24h (`lib/jwt.ts`). A cada pedido e a cada conexão de socket, `lerSessao()` (`lib/sessao.ts`) compara a sessão com `Usuario.sessao`: diferente, ou conta apagada → `401` / `nao_autenticado`. Token sem `sessao` (de antes de 27/12/2026) vale como 0. Custo medido: 3 a 4 ms por pedido. Banco fora do ar é `500` / `indisponivel`, nunca sessão encerrada.
- Senha errada em `/auth/me` e `/auth/me/senha` é `400`, nunca `401`: a tela encerra a sessão a cada `401` com token.
- Trocar ou redefinir a senha soma 1 em `sessao` na mesma escrita da senha (`gravarSenha`) e fecha as conexões de socket da pessoa. A escrita só vale se a senha ainda for a conferida: de duas trocas ao mesmo tempo, uma perde (`400`).
- **Link de "Esqueci a senha" (27/12/2026):** `SITE/redefinir-senha#TOKEN`; depois do `#` o navegador não manda a servidor nenhum. É um JWT de 1 h assinado com uma chave derivada do `JWT_SECRET` e do hash atual da senha: qualquer troca de senha o invalida, sem tabela, e ele não serve como sessão nem o contrário.
- A busca da conta e o envio correm depois da resposta: nem o conteúdo nem o tempo dizem se a conta existe. Um email a cada 2 minutos por conta (em memória), também sem dizer. Falha de envio vai para o log só com os códigos e o endereço mascarado, e libera outro pedido.
- **Apagar a conta** (`apagarConta`, 24/12/2026), nesta ordem: confere a senha; apaga cada mesa da pessoa com `deletarSala()`; numa transação, passa para o dono de cada mesa as fichas (sem a foto) e as montarias (com a imagem), e apaga mensagens, participações, banimentos e a conta. A busca é pelo usuário, não pelas mesas em que ainda é membro: quem saiu ou foi expulso deixou fichas para trás. Se falhar no meio, a conta segue de pé e o pedido pode ser repetido.
- Depois de gravar: apaga as fotos do disco, tira as abas da pessoa das mesas (`expulsarDaSala`) e emite `sala:membros` e `ficha:atualizada`. Falha aqui só vai para o log.
- **Senha esquecida:** `npx tsx scripts/redefinir-senha.ts <email>`, na pasta `backend/` do servidor, troca a senha por uma aleatória, mostra-a uma vez e encerra as sessões (mesa aberta cai em até 15 s, na próxima conferência de `sockets/io.ts`).
- `POST /auth/cadastro`, `POST /auth/login`, `POST /auth/esqueci-senha`, `POST /auth/redefinir-senha`, `PATCH /auth/me/senha` e `DELETE /auth/me` compartilham o mesmo limiter: 10 requisições/min por IP, acima disso `429` ("Muitas tentativas..."). `GET /auth/me` não passa pelo limiter.

## Dependências

- `lib/prisma.ts` — client do banco (tabela `Usuario`).
- `lib/jwt.ts` — `assinarToken()` para emitir o JWT; o link de senha.
- `lib/email.ts` — envio por SMTP (`nodemailer`), ou no console fora de produção.
- `errors/AppError.ts` — erros com status HTTP.
- `middlewares/auth.ts` — `autenticar` em `/auth/me` e `/auth/me/senha` (`401` sem token ou com token inválido/expirado).
- `middlewares/rateLimit.ts` — `authRateLimiter` em cadastro, login, troca e recuperação de senha e exclusão.
- `modules/sala`, `ficha` e `fichaDnd` — `deletarSala`, `membrosDaSala` e a leitura das fichas transferidas.
- `sockets/emissor.ts` e `lib/armazenamento.ts` — avisos às mesas e remoção das fotos ao apagar a conta.
- `bcryptjs` — hash e comparação de senha.

## Testes

`usuario.service.test.ts`: `normalizarEmail`, as rejeições do cadastro que acontecem antes do banco (tamanhos, tipos, 72 bytes, checklist) e `faltasNaSenha`. `testes/conta.test.ts`: apagar a conta, trocar a senha e o script de redefinição, contra o servidor de verdade. `testes/sessao-e-email.test.ts`: sessões encerradas no REST e no socket, o link (uso único, prazo, corridas) e o envio a um SMTP de mentira.
