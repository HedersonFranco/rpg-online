# Módulo mapa

Mapas da sala (upload da imagem, mapa ativo) e tokens sobre eles. Também fornece ao socket a checagem e a gravação do movimento de token.

## Rotas

Upload, listagem e mapa ativo ficam em `sala.routes.ts`; o resto em `/mapas` e `/tokens` (`server.ts`). Todas exigem autenticação.

| Método | Caminho | Quem pode | O que faz |
|---|---|---|---|
| POST | `/salas/:id/mapas` | mestre | Upload multipart (`imagem` + `nome`); grava a imagem e cria o mapa (201). `400` sem nome, sem arquivo ou formato não suportado; `413` acima de 10MB. |
| GET | `/salas/:id/mapas` | mestre | Lista todos os mapas da sala. |
| GET | `/salas/:id/mapa-ativo` | membro da sala | `{ mapa, tokens }` do mapa ativo, ou `{ mapa: null, tokens: [] }`. |
| PUT | `/salas/:id/mapa-ativo` | mestre | Define `{ mapaId }` (ou `null`) como ativo. `400` se o mapa não é desta sala. |
| DELETE | `/mapas/:id` | mestre | Apaga o mapa e a imagem (204). `404` mapa inexistente. |
| POST | `/mapas/:id/tokens` | mestre | Cria token de ficha, NPC ou objeto em `x`,`y` (201). `400` em dados inválidos. Token de montaria se cria por `POST /montarias/:id/token` (módulo montaria). |
| DELETE | `/tokens/:id` | mestre; montaria, qualquer membro | Remove o token (204). `404` token inexistente. |

Quem não é mestre recebe `403`; não-membro, `404` (via `garantirMestre`/`buscarSalaOuFalhar`).

## Regras

- **Limites (05/11/2026, `lib/limites.ts`):** 10 mapas por mesa e 100 tokens por mapa (montarias contam junto). Mestre e vaga são conferidos **antes** do upload (`antesDoUploadDeMapa`): quem não pode, ou a mesa cheia, nem chega a mandar o arquivo. Contar e criar vão numa transação com trava por mesa/mapa (`criarNoLimite`) — pedidos simultâneos não passam do limite. Acima do limite → `400` com a mensagem.
- **Espaço (27/12/2026):** as imagens da mesa (mapas, montarias e fotos de fichas e NPCs) somam no máximo 150 MB (`garantirEspaco()` em `lib/limites.ts`: tamanho real no disco, dentro da trava da mesa). Acima → `400` com o uso, o limite e o que apagar.
- Tipo da imagem detectado pelos bytes (`detectarTipoImagem`): só PNG, JPEG ou WebP. O limite de 10MB é do `multer` (`middlewares/upload.ts`); o `errorHandler` converte em `413`.
- A lista completa de mapas é só do mestre; o jogador só vê o ativo.
- `mapaId` do mapa ativo deve ser string de um mapa da mesma sala, ou `null`.
- Apagar mapa remove o arquivo do armazenamento; os tokens caem por cascade (`onDelete: Cascade` em `Token.mapa`) e `Sala.mapaAtivoId` vira `null` (`SetNull`).
- Nome do mapa e do objeto no mapa: até 100 caracteres (`nomeObrigatorio()`).
- Token: `x`/`y` números finitos com |valor| ≤ 100.000. No máximo um vínculo — ficha (de um dos sistemas), NPC ou montaria (CHECK `token_um_vinculo` no banco, desde 22/10/2026; antes era `token_ficha_xor_npc`). Ficha/NPC precisam ser da mesma sala do mapa. Sem vínculo, `nome` é obrigatório.
- Dados expostos no token (`INCLUIR_DADOS_TOKEN`): da ficha, `id`, `nome`, `usuario_id`, `avatarUrl`, `pv_atual`, `pv_maximo_cache`; do NPC, só `id`, `nome`, `avatarUrl`; da montaria, `id`, `nome`, `imagemUrl`. Todo token traz `escala` (tamanho em relação ao padrão).
- **Quinta edição (22/12/2026):** a coluna é `fichaDndId`, mas o token sai com `fichaId` e `ficha` nos mesmos campos (`apresentarToken()`, por onde passa todo token devolvido ou emitido). `POST /mapas/:id/tokens` recebe `fichaId` nos dois casos; a tabela vem do sistema da mesa.
- Movimento (usado por `sockets/salaSocket.ts`, evento `token:mover`): `podeMoverToken` permite ao mestre qualquer token, e ao jogador o da própria ficha e qualquer montaria; quem não é mais membro não move nada. `salvarPosicaoToken` usa `updateMany`, então soltar um token já apagado não gera erro.
- Tamanho (evento `token:escalar`): só token de montaria muda (`podeEscalarToken`, qualquer membro); `escalaValida` aceita de 0,25 a 10; `salvarEscalaToken` grava com `updateMany`.
- Tempo real (`emitirParaSala`):
  - `mapa:ativo` com `{ mapa, tokens }` ao definir o ativo, e com `{ mapa: null, tokens: [] }` ao apagar o mapa que estava ativo.
  - `token:criado` com `{ token }`.
  - `token:removido` com `{ tokenId }`.

## Dependências

- `lib/prisma.ts` — `Mapa`, `Token`, `Sala`, `Ficha`, `FichaDnd`, `Npc`, `MembroSala`.
- `errors/AppError.ts` — erros com status HTTP.
- `lib/armazenamento.ts` — `detectarTipoImagem`, `salvarArquivo`, `semOrfao`, `removerArquivo`.
- `modules/sala/sala.service.ts` — `buscarSalaOuFalhar` e `garantirMestre`.
- `sockets/emissor.ts` — `emitirParaSala`.
- `middlewares/auth.ts` — `autenticar`; `middlewares/upload.ts` — `uploadMapa` (em `sala.routes.ts`).
- Usado por: `sockets/salaSocket.ts` (`coordenadaValida`, `podeMoverToken`, `salvarPosicaoToken`, `escalaValida`, `podeEscalarToken`, `salvarEscalaToken`) e `modules/montaria` (`coordenadaValida`, `criarTokenNoMapa`).

## Testes

`testes/espaco.test.ts`: teto de imagens da mesa; `lib/armazenamento.test.ts` cobre a detecção de tipo da imagem pelos bytes.
