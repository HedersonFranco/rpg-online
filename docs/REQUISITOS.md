# Documento de requisitos — RPG Online

Versão 1.0 · 29/09/2026 · Autor: Hederson Franco

Mesa virtual de RPG para **Ordem Paranormal** (edições v1.3 e RPG II playtest) e para a **quinta edição (5E 2024)**: vídeo, mapa com tokens,
ficha calculada pelo servidor, chat, rolagem e turnos em tempo real, numa aba só. Produto para lançamento;
código fechado (todos os direitos reservados). Contexto de produto em [`PRODUCT.md`](../PRODUCT.md), sistema
visual em [`DESIGN.md`](../DESIGN.md), decisões em [`CLAUDE.md`](../CLAUDE.md) (e nos de `backend/` e `frontend/`), critérios por etapa em
[`ETAPAS.md`](ETAPAS.md) (as concluídas) e no `CLAUDE.md` (as em andamento).

## Como ler este documento

- **ID**: `RF` = requisito funcional, `RNF` = não funcional, `RN` = regra de negócio, `RS` = restrição.
- **Prioridade**: **E** essencial (sem isso não há lançamento) · **I** importante (lançamento fica pior sem) · **D** desejável.
- **Status**: ✅ implementado e verificado · 🔄 parcial · ⬜ pendente · — fora do escopo da v1.
- **Verificação**: onde o critério foi conferido (etapa do pipeline em `ETAPAS.md` ou no `CLAUDE.md`, teste automatizado ou medição).

---

## 1. Requisitos funcionais

### 1.1 Contas e acesso

| ID | Requisito | Prior. | Status | Verificação |
|---|---|---|---|---|
| RF01 | Cadastrar conta com nome, e-mail e senha (checklist: 8+ caracteres, maiúscula, minúscula, número e símbolo, conferido no servidor e mostrado ao vivo no cadastro) | E | ✅ | Etapa 3; checklist em 21/10/2026 (testes do serviço + navegador em 375 px) |
| RF02 | Entrar com e-mail e senha; sessão por token JWT | E | ✅ | Etapa 3 |
| RF03 | Manter a sessão ao recarregar a página | E | ✅ | Etapa 8 |
| RF04 | Sair da conta | E | ✅ | Etapa 8 |
| RF05 | Página de apresentação pública (o que é, por que existe, para quem, como funciona) | I | ✅ | Etapa 11 (textos a reescrever pelo autor) |
| RF56 | Apagar a própria conta, com a senha: as mesas da pessoa somem; nas dos outros, fichas e montarias passam para o dono da mesa | E | ✅ | 24/12/2026: `testes/conta.test.ts` e navegador com duas contas |
| RF57 | Trocar a senha logado, encerrando na hora as outras sessões | E | ✅ | 27/12/2026: `testes/sessao-e-email.test.ts` e `e2e/senha.spec.ts` |
| RF58 | Recuperar a senha por email (link de 1 h, uso único); script no servidor como reserva | E | 🔄 | 27/12/2026: `testes/sessao-e-email.test.ts` com servidor de email de mentira. Falta enviar um email de verdade |

### 1.2 Mesas e membros

| ID | Requisito | Prior. | Status | Verificação |
|---|---|---|---|---|
| RF10 | Criar mesa escolhendo o sistema (Ordem Paranormal RPG, RPG II ou quinta edição) | E | ✅ | Etapa 4; quinta edição em 22/12/2026 |
| RF11 | Listar as mesas de que participo, com o meu papel | E | ✅ | Etapa 4 |
| RF12 | Convidar por link; entrar na mesa pelo link | E | ✅ | Etapa 4 |
| RF13 | Trocar o papel de um membro (mestre/jogador) | I | ✅ | Etapa 4 + tela Membros |
| RF14 | Expulsar membro | I | ✅ | Etapa 11 (teste ponta a ponta) |
| RF15 | Banir e desbanir membro | I | ✅ | Etapa 11 (teste ponta a ponta) |
| RF16 | Apagar mesa | I | ✅ | Etapa 11 (teste ponta a ponta) |

### 1.3 Ficha de personagem (Ordem Paranormal RPG v1.3)

| ID | Requisito | Prior. | Status | Verificação |
|---|---|---|---|---|
| RF20 | Criar ficha: nome, classe, origem, trilha, NEX e 5 atributos | E | ✅ | Etapa 6 |
| RF21 | PV, PE e Sanidade máximos calculados pelo servidor com a fórmula do livro | E | ✅ | Etapa 5 (testes) |
| RF22 | Ajustar PV/PE/Sanidade atuais, validado no servidor: PV e Sanidade podem passar do máximo (até 999, revisto em 30/09/2026); PE fica em 0 ≤ atual ≤ máximo. Botões de ±1 e, em PV/PE, ±5 | E | ✅ | Etapa 6; revisto em 30/09/2026 (API 13/13, tela 9/9) |
| RF40 | Defesa na ficha, calculada no servidor: Defesa = 10 + Agi + bônus informado; Esquiva (treinado em Reflexos) e Bloqueio (treinado em Fortitude, RD) — livro p. 42 e p. 87 | I | ✅ | 30/09/2026 (motor: `calcularDefesa`, 3 testes; API e tela) |
| RF23 | 28 perícias com grau de treino; teste "(atributo)d20 + bônus" calculado no servidor | E | ✅ | Etapa 5/6 |
| RF24 | Rituais, habilidades, poderes e equipamentos cadastrados na ficha | E | ✅ | Etapa 6 |
| RF25 | Habilidades de classe desbloqueadas até o NEX atual | I | ✅ | Etapa 2 (seed + testes) |
| RF26 | Inventário em texto livre | I | ✅ | Etapa 6 |
| RF27 | Ficha de Ordem Paranormal RPG II | I | ⬜ | Sem CRUD nem tela; o playtest não publicou criação de personagem |
| RF47 | Aba Favoritos na ficha: estrela em rituais, habilidades, poderes e equipamentos; a aba, no topo das divisórias, lista os marcados por tipo | D | ✅ | 22/10/2026 (API: 400/403; navegador com duas abas, ao vivo) |
| RF28 | Apagar ficha (agente), pelo dono ou pelo mestre, com confirmação; os tokens dela saem dos mapas | D | ✅ | 21/10/2026 (API: 403/401/204/404; navegador com duas abas, tempo real) |
| RF49 | Armas na ficha: equipamento com tipo (corpo a corpo, arremesso, disparo, fogo), dano, dano extra, bônus de ataque e crítico (margem/multiplicador, ajustáveis por poderes); três botões calculados no servidor — ATAQUE (Luta ou Pontaria da ficha + bônus, com "Ameaça de crítico"), DANO (Força somada em corpo a corpo e arremesso) e CRÍTICO (só os dados multiplicados) — no cartão e nos Favoritos | I | ✅ | 05/11/2026 (motor: 8 testes; API e socket: 29/29; tela: 12/12 com duas contas no Firefox 159, painel em 320px — inclusive Dano e Crítico livres logo depois do Ataque) |

### 1.4 Ficha da quinta edição (5E 2024)

Regras, banco, API e decisões em [`DND.md`](DND.md). Verificado em 22/12/2026: 57 testes do motor e da validação; tabelas das 12 classes
comparadas por script com o texto do SRD 5.2.1; API e socket com contas de mestre, jogador e intruso; Edge com duas contas e o servidor real.

| ID | Requisito | Prior. | Status | Verificação |
|---|---|---|---|---|
| RF50 | Criar personagem com uma ou mais classes (até o nível 20 somado), espécie, antecedente e 6 atributos; Vida, CA, proficiência, perícias, salvaguardas e espaços de magia calculados no servidor | E | ✅ | Motor; tela |
| RF51 | Vida por dano, cura e temporários; salvaguardas contra a morte, estados Morrendo/Estável/Morto; dados de vida e descansos curto e longo | E | ✅ | Motor; API; tela |
| RF52 | Magias, características, talentos e itens digitados pelo jogador; espaços de magia gastos na ficha; armas e magias com ataque, dano e crítico | E | ✅ | Motor; API; tela |
| RF53 | Vantagem e desvantagem por rolagem; perícia, atributo, salvaguarda, iniciativa e ataque mágico rolados da ficha | E | ✅ | Motor; socket; tela |
| RF54 | Tema próprio nas mesas da quinta edição e lista de mesas separada por jogo | I | ✅ | Tela; mesas de Ordem comparadas com a versão anterior, sem diferença |
| RF55 | NPC com CA, tokens, combate e iniciativa rolada também na quinta edição | E | ✅ | API; socket; tela com duas contas |

### 1.5 Mesa em jogo

| ID | Requisito | Prior. | Status | Verificação |
|---|---|---|---|---|
| RF30 | Chat da mesa com histórico | E | ✅ | Etapa 9 |
| RF31 | Rolagem de dados feita no servidor (soma, maior, menor) | E | ✅ | Etapa 9 (testes) |
| RF41 | Rolar teste de perícia e de atributo direto da ficha; dados e bônus montados no servidor a partir da ficha (dono ou mestre) | I | ✅ | 01/10/2026 (motor 4 testes; socket 19/19; tela 13/13) |
| RF42 | Rolagem de dano por expressão livre ("2d6+1d8+3") | I | ✅ | 01/10/2026 (motor 5 testes; socket; tela) |
| RF43 | Iniciativa das fichas rolada pelo servidor no "Iniciar combate" (mestre), visível no chat e editável antes de iniciar | I | ✅ | 01/10/2026 (socket; tela) |
| RF46 | Rolagem do mestre em segredo (RN14), com opção de avisar os jogadores por uma frase sem resultado | I | ✅ | 22/10/2026 (navegador com duas abas: 8 verificações, inclusive recarregar sem vazar segredo) |
| RF45 | Bilhete de rolagem compacto: "INV (INT) · Franco" com o d20 em hexágono e a quantidade de dados (atributo 0 = ⬡-1); nome por extenso no título | D | ✅ | 22/10/2026 (motor: sigla e atributo no teste; navegador: ficha e chat do mestre) |
| RF32 | Combate: iniciativa informada pelo mestre (ou rolada pelo servidor para fichas, RF43), vez de quem, fila, encerrar turno | E | ✅ | Etapa 9 |
| RF33 | Enviar mapas e escolher o mapa da mesa (só o mestre) | E | ✅ | Etapa 10 |
| RF44 | Vídeo para a mesa: o mestre roda um vídeo para todos no lugar do mapa; ao terminar, ou se o mestre encerrar, o mapa volta como estava (tokens e zoom intactos). Quem entra ou reconecta no meio começa do ponto em que a mesa está | D | ⬜ | Proposto em 21/10/2026. A decidir: origem do vídeo (enviado ao sistema × link externo), limite de tamanho e formato, controles além de rodar/encerrar |
| RF34 | Tokens de ficha, NPC ou objeto; arrastar ao vivo | E | ✅ | Etapa 10 |
| RF48 | Montarias: biblioteca da mesa (qualquer membro salva nome + imagem até 2 MB); no mapa, o token fica sempre por baixo dos outros, qualquer membro move, muda o tamanho (alça no canto ou −/+) e tira; apaga quem salvou ou o mestre | I | ✅ | 22/10/2026 (API: 18 verificações; navegador com duas abas: 11) |
| RF35 | Zoom e pan por mouse e por toque | E | ✅ | Etapa 10 |
| RF36 | Vídeo e áudio entre os participantes (opcional) | E | 🔄 | Etapa 10 — falta teste entre redes diferentes (exige TURN) |
| RF37 | NPCs: criar, editar, apagar; campos pelo sistema da mesa (só o mestre) | I | ✅ | Etapa 7 + tela NPCs |
| RF38 | Biblioteca (pastas de NPCs, documentos, mapas) | D | 🔄 | API pronta (Etapa 7), sem tela |
| RF39 | Notas / documentos | D | ⬜ | Entidade existe, sem API nem tela |

---

## 2. Regras de negócio

| ID | Regra |
|---|---|
| RN01 | Cada pessoa é dona de até 3 mesas; pode participar de quantas quiser. |
| RN02 | O papel (mestre/jogador) é por pessoa **e** mesa, não fixo no perfil. Quem cria a mesa é dono e mestre. |
| RN03 | Cada mesa tem um sistema, escolhido na criação e imutável; a ficha herda o sistema da mesa. |
| RN04 | O convite expira em 7 dias e só o dono o gera **e o vê** (a API não entrega o link a outros membros). |
| RN05 | Só o dono expulsa, bane, desbane, troca papel e apaga a mesa. O dono não pode ser removido. Quem não é dono pode sair sozinho; as fichas ficam na mesa. |
| RN06 | Banido não entra pela mesa por nenhum convite até ser desbanido. As fichas de quem sai ficam na mesa. |
| RN07 | Jogador edita as próprias fichas; mestre edita qualquer ficha da mesa. Conflito: vale a última escrita. |
| RN08 | O servidor é o único que calcula valores derivados (PV/PE/San máximos, testes, habilidades). |
| RN09 | NPCs são blocos de estatística fixos (não passam pelo motor) e são só do mestre; o jogador vê apenas o nome do token. |
| RN10 | Só o mestre cria/remove tokens e escolhe o mapa; o jogador move só o token da própria ficha. |
| RN11 | Só quem está na vez ou o mestre encerram o turno. O combate vive em memória: se o servidor reiniciar, a tela avisa. |
| RN12 | A rolagem não é gravada; só a última de cada mesa fica em memória. O chat é gravado (até 1000 caracteres). |
| RN13 | Toda ação destrutiva pede confirmação. |
| RN14 | A rolagem do mestre é secreta: só os mestres a recebem (e ela não fica como a última da mesa). Com o aviso ligado, os jogadores veem só uma frase, sem resultado. As rolagens dos jogadores e a Iniciativa que o mestre rola para as fichas deles são abertas para todos. Exceção (24/12/2026): na quinta edição, a salvaguarda contra a morte e o dado de vida rolados pelo mestre também são abertos, porque mudam a ficha, que todos veem. |
| RN15 | Limites por mesa (05/11/2026, escolhidos medindo): 10 mapas, 100 tokens por mapa, 40 agentes, 100 entradas por ficha, 200 NPCs, 20 montarias, 100 pastas; 150 MB de imagens (27/12/2026). Acima do limite, o pedido é recusado com mensagem que diz o que apagar; pedidos simultâneos não passam do limite. Números e medições no CLAUDE.md, "Limites por mesa". Nomes (mesa, agente, origem, trilha, NPC, pasta, mapa, objeto no mapa) têm até 100 caracteres, e os atributos do NPC até 4000 (12/11/2026). |

---

## 3. Requisitos não funcionais

Medidos em 29/09/2026 contra o build de produção (`vite preview`), backend local e PostgreSQL 16 em Docker,
com 6 contas numa mesma mesa (1 mestre + 5 jogadores). Navegador: Microsoft Edge (Chromium) headless.

| ID | Categoria | Meta | Medido | Status |
|---|---|---|---|---|
| RNF01 | Resposta da API REST | < 500 ms em carga normal | p95 ≤ 40 ms em todas as rotas medidas (ver 3.1) | ✅ |
| RNF02 | Latência de evento em tempo real | < 150 ms percebida | 6 conexões: chat p95 16 ms, rolagem p95 3 ms, token p95 9 ms | ✅ |
| RNF03 | Carregamento da tela de mesa | < 3 s em 10 Mbps | 1,47–1,80 s (rede limitada a 10 Mbps, 40 ms, sem cache; mapa de 659 KB) | ✅ |
| RNF04 | Participantes por mesa | 6 (1 mestre + 5 jogadores) | 6 conexões simultâneas sem perda nem degradação | ✅ |
| RNF05 | Navegadores | Chrome, Firefox, Edge 120+ e Safari 17+ | Edge/Chromium completo. Firefox 159 (04/11/2026, build de produção, duas instâncias): fluxo principal sem o vídeo — 15 passos ok, de 375px a 1280px (cadastro, login, convite, mesa, ficha, Vida, mapa, token 30 ms, zoom, combate, chat, rolagem) | 🔄 Vídeo no Firefox não verificado: nesta máquina ele não reúne candidatos ICE nem numa página em branco (o Chromium, na mesma rede, conecta). Teclado no Firefox não verificável por automação (janela sem foco). Safari não testado (só em aparelho Apple) |
| RNF06 | Tema | Escuro como padrão | Produto inteiro no tema escuro "Dossiê de caso" | ✅ |
| RNF07 | Validade da sessão | JWT de 24 h, sem refresh token | 24 h (lido do token emitido). A conexão em tempo real também vence (12/11/2026): o servidor a derruba quando o JWT expira e a aba aberta vai para o login — no Edge, 0,1 s depois de vencer | ✅ |
| RNF08 | Proteção de login | 10 tentativas/min por IP em `/auth`; a 11ª → 429 | 10 × 401 e a 11ª × 429. Email inexistente leva o mesmo tempo que senha errada (12/11/2026: 96 ms × 93,5 ms; antes respondia sem rodar o bcrypt e o tempo entregava quem tem conta) | ✅ |
| RNF09 | Upload de mapa | Máx. 10 MB; tipo pelos bytes | 10,5 MB → 413; tipo detectado pelos bytes (Etapa 10) | ✅ |
| RNF10 | Upload de avatar | Máx. 2 MB | Foto de agente e de NPC (10/11/2026, API + build de produção no navegador): 2,5 MB → 413; HTML com nome .png → 400; quem não pode → 403 antes de o arquivo chegar ao servidor; trocar, tirar ou apagar ficha/NPC/mesa apaga o arquivo antigo; token muda ao vivo na outra tela. Desde 24/12/2026 a foto é reduzida no navegador (até 1024 px, sem metadados) antes do envio, e o limite vale para o resultado: JPEG de 5,4 MB com localização → 131 KB sem ela | ✅ |
| RNF11 | Reconexão do socket | Automática em até 30 s | Queda percebida em 15 s; reconectou 1,3 s depois de a rede voltar | ✅ |
| RNF12 | Reconexão do vídeo | Automática; após 3 falhas, botão "Reconectar" | Verificado na Etapa 10 (queda simulada, os dois papéis) | ✅ |
| RNF13 | Degradação sem câmera | Mesa funciona em texto + mapa | Verificado na Etapa 10 | ✅ |
| RNF14 | Estados de erro e de carregamento | Nenhuma tela branca; carregamento após 300 ms | Verificado nas Etapas 8–11; erro geral capturado (`ErrorBoundary`) | ✅ |
| RNF15 | Confirmação em ação destrutiva | Toda ação destrutiva confirma | Apagar conta, apagar mesa, sair da mesa, expulsar, banir, remover mapa/token/NPC, apagar agente, apagar entrada da ficha, encerrar combate | ✅ |
| RNF16 | Texto do usuário seguro (XSS) | Todo texto sanitizado | Nenhum HTML cru no frontend (React escapa); chat com `<b>` aparece como texto | ✅ |
| RNF17 | Acessibilidade | WCAG AA como régua | Contraste AA, foco visível, abas por teclado, diálogos com foco preso, texto ≥ 12 px. Auditada em 27/12/2026 no Edge, nas nove telas (axe, só teclado, zoom de 200%, cores forçadas); achados corrigidos. A mesa exige 1280 px (RS02) | 🔄 Falta a escuta com leitor de tela (Narrador) no fluxo principal; roteiro no [PR 14](https://github.com/HedersonFranco/rpg-online/pull/14) |
| RNF18 | Fluxo principal sem erro no console | Login → mesa → ficha → combate → mapa | Zero erros no console no build de produção | ✅ |
| RNF19 | Abuso no tempo real | Teto de eventos por conexão, sem atingir o uso normal | 60 eventos/s por conexão (12/11/2026): 150 mensagens de uma vez → 60 aceitas e 90 × 429; arrastar token no ritmo do cliente (~30/s) nunca bate no teto | ✅ |

### 3.1 Tempos da API (30 chamadas cada, milissegundos)

| Rota | p50 | p95 | máx. |
|---|---|---|---|
| `GET /salas` | 6,5 | 9,5 | 9,5 |
| `GET /salas/:id` | 8,0 | 9,4 | 9,8 |
| `GET /salas/:id/fichas` | 15,8 | 18,7 | 19,2 |
| `GET /salas/:id/mapa-ativo` | 13,1 | 16,3 | 20,7 |
| `PATCH /fichas/:id` (recalcula a ficha) | 29,6 | 38,3 | 42,1 |

---

## 4. Restrições

| ID | Restrição |
|---|---|
| RS01 | Stack fixa: React 19 + Vite + TypeScript + Tailwind v4 no frontend; Node + Express 5 + TypeScript 7 + Socket.IO + PeerJS + PostgreSQL 16 + Prisma 7 no backend. |
| RS02 | A tela de mesa exige no mínimo 1280 px de largura; login, cadastro, lista e apresentação funcionam no celular (375 px). |
| RS03 | Licença da Comunidade de Ordem Paranormal (v1.0): sem arte, texto, logo ou nomes próprios do cânone; aviso literal e selo obrigatórios; sem material gerado por IA em conteúdo comercial; LGPD (não vender nem compartilhar dados pessoais). |
| RS06 | SRD 5.2.1 (CC-BY-4.0): atribuição literal em inglês no rodapé da apresentação; sem a marca, logo, arte ou nome fora do SRD. Na tela o jogo se chama "Quinta edição (5E 2024)". |
| RS04 | Código fechado: repositório público só como portfólio; nenhuma licença de uso. |
| RS05 | Vídeo P2P em malha: acima de 6 pessoas a banda de cada um não escala. |

## 5. Fora do escopo da v1

Histórico de rolagens; Redis / estado distribuído; regras mecânicas de itens (dano, crítico, munição);
motor de cálculo para NPCs; outros sistemas além de Ordem Paranormal e da quinta edição; na quinta edição, catálogo de magias e itens e conjuradores de um terço; ferramentas de anotação no mapa
(lápis, linha, texto, régua, grade); mapas com vários pisos; tema claro; refresh token.

## 6. Pendências para o lançamento

1. **Textos da página de apresentação** reescritos pelo autor (a primeira versão foi escrita com IA — RS03).
2. **Vídeo entre redes diferentes**: com o site hospedado (o coturn já está no `deploy/`), testar com dois dispositivos (RF36).
3. **Firefox e Safari** (RNF05): no Firefox falta só o vídeo, num computador em que ele reúna candidatos ICE; no Safari, o fluxo principal inteiro, num Mac ou iPhone.
4. **Conferir uma ficha contra o C.R.I.S.** (Etapa 6), manualmente.
5. **Ficha de RPG II** (RF27), quando o playtest publicar a criação de personagem.
6. **Licenças juntas:** perguntar ao licenciante de Ordem Paranormal se o selo da Licença da Comunidade pode ficar na capa de um produto que também atende a quinta edição.
7. Produção: contratar o servidor e seguir [HOSPEDAGEM.md](HOSPEDAGEM.md) (CORS restrito, senha própria do Postgres, TURN com credencial temporária, HTTPS e cópia diária já estão no `deploy/`); publicar a política de privacidade (LGPD).
