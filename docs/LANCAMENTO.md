# O que falta para lançar

Levantado em 27/12/2026. O sistema está pronto para um teste fechado; o que falta depende do Hederson. Este arquivo diz o que fazer, em que ordem e quando cada item conta como feito. Decisões e motivos: [DECISOES.md](DECISOES.md). Servidor: [HOSPEDAGEM.md](HOSPEDAGEM.md).

## Resumo

| # | O que | Trava o quê | Feito quando |
|---|---|---|---|
| 1 | [Escolher o nome definitivo](#1-nome) | Domínio, email, política | O nome está decidido e o domínio, livre |
| 2 | [Perguntar ao licenciante](#2-perguntas-ao-licenciante) | Abrir ao público | Há resposta por escrito |
| 3 | [Revisão de segurança do `deploy/`](#3-revisão-de-segurança) | Publicar | A revisão rodou e os achados foram corrigidos |
| 4 | [Textos da apresentação](#4-textos-da-apresentação) | Abrir ao público | Todos os textos são do Hederson |
| 5 | [Política de privacidade](#5-política-de-privacidade) | Abrir ao público | Texto revisado por advogado e publicado no site |
| 6 | [Testes que pedem uma pessoa](#6-testes-que-pedem-uma-pessoa) | Fechar as Etapas 6 e 11 | Cada roteiro foi seguido e anotado |
| 7 | [CI obrigatório](#7-ci-obrigatório) | Nada; protege a `main` | O GitHub recusa merge com teste vermelho |
| 8 | [Servidor, domínio, cópias e email](#8-servidor-e-teste-fechado) | Teste fechado | `/health` responde e um email de verdade chegou |
| 9 | [Teste fechado com um grupo](#8-servidor-e-teste-fechado) | Abrir ao público | Uma sessão inteira aconteceu, com vídeo entre duas redes |

Os itens 1 a 7 não custam nada e podem ser feitos em qualquer ordem, menos o 1, que vem antes do domínio. A única despesa certa está no 8; o advogado do item 5 pode ser outra.

## 1. Nome

"RPG Online" é provisório. O nome entra no domínio, no remetente dos emails e na política, então decida antes de comprar qualquer coisa.

- Não pode ter "Ordem Paranormal", nem nome parecido, nem "D&D" (as licenças proíbem).
- Veja se o `.com.br` está livre no Registro.br e se já existe marca igual no INPI.
- Com o nome decidido, trocar nas telas é tarefa do Claude.

## 2. Perguntas ao licenciante

Pelo contato indicado em https://ordemparanormal.com.br/licenca:

1. O selo e o aviso podem ficar na capa de um site que também atende a quinta edição?
2. Código escrito com ajuda de IA conta como "material gerado por IA"?
3. Doação ou anúncio contam como cobrança?
4. A licença pede aviso para conteúdo sensível. Numa mesa virtual, em que quem escreve são os jogadores, ele é necessário? Onde?

As artes da capa e da masmorra foram feitas por IA. Valem só enquanto o site for gratuito, com o aviso que já está junto ao selo. **Antes de cobrar qualquer coisa, troque as duas.**

## 3. Revisão de segurança

A de 27/12/2026 foi interrompida. Abra uma sessão nova do Claude Code na pasta do projeto e peça uma revisão de segurança da pasta `deploy/`. Só publique depois dela.

## 4. Textos da apresentação

A primeira versão foi escrita por IA. Ficam em `frontend/src/pages/Apresentacao/Apresentacao.tsx`:

- [ ] Título e frase da capa
- [ ] As quatro etapas (`ETAPAS`)
- [ ] "Por que existe"
- [ ] "Para quem" (`PUBLICOS`)
- [ ] "Monte a sua mesa"

Não mude: o aviso da Licença da Comunidade, a atribuição do SRD em inglês (rodapé) e o aviso de IA enquanto as artes estiverem lá. Não cite outros produtos pelo nome. Escreva numa mensagem se preferir; o Claude só coloca no lugar.

## 5. Política de privacidade

O texto precisa ser do Hederson, com revisão jurídica. Abaixo, os fatos conferidos no código.

**O que é guardado**

- Nome, email e senha. A senha fica só como hash (bcrypt), nunca legível.
- Mesas, papel em cada uma e banimentos; fichas, NPCs, mensagens, mapas, montarias e fotos; datas de criação e alteração.
- Só na memória do servidor: combate, última rolagem e IP, para limitar tentativas de login.
- No navegador: o token da sessão e preferências da tela. O site não cria cookies.
- Não há análise de visitas nem anúncios. As fontes são do próprio site.
- O servidor não grava registro de acesso, só erros, que podem conter trechos do pedido.

**Por quanto tempo**

- Sessão: 24 horas, ou até a troca da senha. Convite: 7 dias. Link de recuperação de senha: 1 hora.
- O resto fica até alguém apagar o item, a mesa ou a conta.
- Cópias de segurança: 30 dias, cifradas (as 7 últimas ficam mesmo mais velhas, se as cópias pararem).

**Quem vê**

- Participantes da mesa: nome, fichas, mensagens, montarias e o mapa ativo. Lista de mapas e NPCs: só o mestre; do NPC com token no mapa ativo, os jogadores veem nome e foto.
- O email não aparece para outros usuários.
- Imagens abrem para quem tiver o endereço delas, sem login. O endereço é um código aleatório.
- Quem administra o servidor tem acesso ao banco e aos arquivos.

**Quem recebe dados de fora do site**

- O serviço de email: o endereço de quem pede a recuperação de senha. Pode ficar fora do Brasil.
- A hospedagem e o serviço das cópias (cifradas).

**Vídeo e IP**

- Áudio e vídeo vão direto entre os participantes, ou passam cifrados pelo nosso `coturn`. Nada é gravado.
- A ligação direta pode mostrar o IP de cada pessoa às outras da mesa. **Ela é montada ao abrir a mesa, mesmo sem ligar a câmera.**
- Com o `coturn` no ar, o navegador não consulta o Google.

**Metadados das imagens:** fotos de ficha, NPC e montaria perdem os metadados, inclusive a localização. **Mapas são guardados como foram enviados.**

**Ao apagar a conta**

- Some: nome, email, senha, mensagens, participações, banimentos, fotos das fichas e as mesas próprias inteiras.
- Fica nas mesas dos outros, com o dono da mesa: fichas sem a foto, montarias, e mapas e NPCs que a pessoa enviou como mestre. Mapas e NPCs não registram quem os enviou.
- Das cópias de segurança, some em até 30 dias.

**O que ainda não existe:** trocar nome ou email e baixar os próprios dados. Esses pedidos dependem do email de contato da política.

**Perguntas para o advogado**

1. O Marco Civil exige guardar registro de acesso no nosso caso? Por quanto tempo?
2. É preciso idade mínima ou autorização dos pais? O ECA Digital (Lei 15.211/2025) se aplica?
3. É preciso um termo de uso além da política?
4. O aceite no cadastro precisa ficar gravado, com data?

Com o texto pronto, o Claude cria a página, os links e, se for preciso, o aceite no cadastro.

## 6. Testes que pedem uma pessoa

### Narrador do Windows (cerca de 20 minutos)

**Ctrl+Win+Enter** liga e desliga. Use o Edge e só o teclado: Tab anda, Enter ativa. Para a segunda pessoa, abra uma janela anônima.

1. **Cadastro.** Ouvir o nome de cada campo e, na senha, o que ainda falta.
2. **Suas mesas.** Na pasta, ouvir sistema, nome, data e papel. Escolha Ordem Paranormal RPG II: ouvir "Este sistema ainda não tem ficha de personagem". Volte para o RPG e crie a mesa.
3. **Novo agente.** O foco cai em "Nome do personagem". Depois de criar, ouvir "Ficha", a aba.
4. **Diminuir Vida**, Enter duas vezes. Ouvir o valor novo a cada vez, sem sair do botão.
5. **Rolar Luta.** Ouvir "Luta", o nome do agente e o total. Role de novo: ouvir outra vez, mesmo se o número repetir.
6. **Mapa, no token do agente.** Ouvir o nome e "Enter seleciona. As setas movem o token". Mova com as setas.
7. **Iniciar combate** (mestre). Ouvir o título do diálogo. Ao iniciar, o jogador ouve "Rodada 1, sua vez" e o mestre, "Rodada 1, vez", com o nome.
8. **Encerrar turno.** Ouvir de quem é a vez agora.
9. **Chat, com a aba aberta.** A outra pessoa escreve: ouvir o nome e a mensagem. O histórico não deve ser lido inteiro ao abrir.
10. **Sair desta mesa.** No diálogo, ouvir o título e a explicação. Esc volta ao botão. Ao confirmar, ouvir "Suas mesas" e "Você saiu de...".
11. **Conta, trocar senha.** Ouvir "Senha trocada".

Anote o passo em que não ouviu o esperado. Fecha o RNF17.

### Ficha contra o C.R.I.S. (cerca de 10 minutos)

Monte o mesmo agente nos dois, um por classe, em NEX 5%, 50% e 99%. Compare Vida, Esforço, Sanidade e o teste de três perícias. Fecha a Etapa 6.

### Outros navegadores (precisa do site no ar)

- **Safari 17 ou mais novo**, num Mac: cadastro, mesa, ficha, mapa, câmera. No iPhone, só entrada, lista de mesas e apresentação.
- **Firefox**, em outro computador: vídeo e uso pelo teclado. O resto já foi testado.

Fecha o RNF05.

## 7. CI obrigatório

No GitHub, em **Settings → Rules → Rulesets → New branch ruleset**:

1. Nome `main`, *Enforcement status* em **Active**, alvo **Include default branch**.
2. Marque **Require status checks to pass** e adicione `backend`, `frontend`, `tela` e `hospedagem`.
3. Marque também **Block force pushes** e salve.

## 8. Servidor e teste fechado

Siga [HOSPEDAGEM.md](HOSPEDAGEM.md) na ordem. Custa perto de R$ 60 no primeiro mês e R$ 109 por mês depois, mais R$ 40 por ano do domínio.

O cadastro é aberto: quem tiver o endereço cria conta. No teste fechado, não divulgue o endereço.

No dia do teste, com o grupo:

- [ ] "Esqueci a senha" chega por email e não cai no spam
- [ ] Vídeo entre duas redes, uma no wifi e outra no 4G (fecha a Etapa 10)
- [ ] Uma sessão inteira sem abrir outro programa
- [ ] Uma cópia de segurança do dia existe e foi restaurada uma vez, antes de haver dado de verdade
- [ ] Safari e Firefox (item 6)

## Depois do lançamento

Nada disto trava. Cada linha é um pedido ao Claude, quando fizer falta.

| O que | Quando |
|---|---|
| Trocar nome e email na conta | Se os pedidos por email incomodarem |
| Baixar os próprios dados; passar a mesa para outro dono | Se alguém pedir |
| Ficha de Ordem Paranormal RPG II | Quando o playtest publicar a criação de personagem |
| Biblioteca, notas e vídeo para a mesa (RF38, RF39, RF44) | Escolha de produto; o RF44 tem decisões em aberto |
| Dividir o pacote do site | Se a mesa passar de 3 s a 10 Mbps (hoje, até 2,2 s) |
| Prisma 8 | Tira os 4 avisos de segurança que sobraram no comando que atualiza o banco |
| Tema claro, anotações no mapa, mapa com andares | v2 |
