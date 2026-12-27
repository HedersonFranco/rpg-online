# Quinta edição (D&D 2024) — regras, contrato e decisões

Terceiro sistema de regras das mesas. Fonte única das regras: **SRD 5.2.1** (CC-BY-4.0). Nada vem dos livros
fechados. Este arquivo é o contrato entre motor, API e telas: mudou aqui, muda nos três.

## Decisões (22/12/2026)

- **Edição:** regras de 2024 (SRD 5.2.1). A de 2014 não entra.
- **Multiclasse desde a primeira versão**, até o nível total 20.
- **Vida:** valor fixo por nível, calculado no servidor, mais `pv_ajuste` (talento, item ou quem rolou na mesa).
- **Magias, características, talentos e itens:** o jogador digita os seus. Sem catálogo.
- **Visual:** tema próprio de fantasia medieval, azul-noite e ouro (27/12/2026), só nas mesas deste sistema. Ordem Paranormal, login e
  página inicial seguem no Dossiê de caso. A lista de mesas separa as mesas por sistema.
- **Nome na tela:** "Quinta edição (5E 2024)". "Dungeons & Dragons" e "D&D" são marcas da Wizards; a licença do SRD
  cobre as regras, não a marca. Não usar marca, logo nem arte deles na interface.
- **Criação livre:** o pré-requisito de multiclasse (13 no atributo principal) vira **aviso**, não bloqueio.

### Fica de fora
Multiclasse com conjuradores de um terço (não estão no SRD), catálogo de magias, moedas como campo (vão no
inventário), experiência, conferir acerto contra CA, aplicar condição sozinho (exceto exaustão), conversão entre sistemas.

## Atribuição obrigatória (texto literal, em inglês, na página `/sobre`)

> This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

Nenhuma outra atribuição à Wizards.

## Regras do motor (`backend/src/engine/dnd/`, funções puras, sem banco)

- **Modificador** = `floor((valor − 10) / 2)`. Valores de 1 a 30.
- **Nível total** = soma dos níveis das classes (1 a 20). **Proficiência** = `2 + floor((nível − 1) / 4)`.
- **Teste de atributo** = d20 + mod. **Perícia** = d20 + mod + proficiência (dobrada com especialização).
  **Pau pra toda obra** (Bardo nível 2+): metade da proficiência, para baixo, nas perícias sem proficiência.
  Não vale para Iniciativa (não usa perícia), salvaguarda nem teste de atributo puro.
- **Salvaguarda** = d20 + mod + proficiência, se proficiente. Só a **classe inicial** dá salvaguardas; o resto é
  `salvaguardasExtras`, marcado à mão.
- **Iniciativa** = d20 + mod Des + `iniciativa_bonus`. **Percepção passiva** = 10 + bônus de Percepção.
- **Exaustão** (0 a 6; 6 = morto): −2 × nível em todo teste de d20 (perícia, atributo, salvaguarda, ataque, iniciativa,
  morte) e no valor da Percepção passiva; −1,5 m × nível no deslocamento. Dano e CD não mudam.
- **Vantagem / desvantagem:** 2d20, fica com o maior / menor.
- **Vida máxima** = dado cheio da classe inicial + Con, depois o valor fixo + Con por nível (cada nível soma no
  mínimo 1), + `pv_ajuste`; total mínimo 1.
- **CA** = a melhor base possível + escudo (2) + `ca_bonus`. Sem armadura: 10 + Des; Bárbaro: 10 + Des + Con
  (com ou sem escudo); Monge: 10 + Des + Sab (só sem escudo). Leve: base + Des. Média: base + Des (máx. 2).
  Pesada: base.
- **Conjuração**, por classe: CD = 8 + prof + mod; ataque = prof + mod (− exaustão na rolagem).
- **Espaços de magia:** nível de conjurador = Bardo + Clérigo + Druida + Feiticeiro + Mago +
  `ceil(Paladino/2)` + `ceil(Patrulheiro/2)`, na tabela única abaixo (o arredondamento para cima reproduz também
  as tabelas de classe única). Quando há Paladino **e** Patrulheiro, arredonda cada um (o SRD é ambíguo).
- **Magia de pacto** (Bruxo): espaços à parte, voltam no descanso curto ou longo.
- **Crítico:** 20 natural; `margemCritico` cobre quem acerta crítico com 19 ou 18. Dobra **todos** os dados
  (inclusive o dano extra), nunca os bônus fixos. 20 natural sempre acerta, 1 natural sempre erra. Na margem abaixo
  de 20 o acerto **não** é automático: sai como ameaça (`ameacaCritico`), e a mesa compara o total com a CA.
- **Ataque com arma** = d20 + prof (se `proficiente`) + mod + `bonusMagico`. Atributo: corpo a corpo → For;
  à distância → Des; com `acuidade` → o maior entre os dois. **Dano** = dados + mod + `bonusMagico` + extra.
  Aceita número sem dado (ataque desarmado e zarabatana causam 1). Até 50 dados digitados; o crítico, até 100.
- **Morte:** com 0 PV, d20 (− exaustão). ≥ 10 sucesso, senão falha; 1 natural = duas falhas; 20 natural = volta
  com 1 PV. Três sucessos = estável, três falhas = morto. Recuperar PV zera a contagem. Estável ou morto não rola.
- **Dano:** tira primeiro dos PV temporários; PV nunca passa de 0 a máximo. Dano com 0 PV: uma falha na morte, duas se
  veio de acerto crítico (e deixa de ser estável). Temporários que absorvem todo o dano: nenhuma falha.
  Se o que sobra depois de chegar a 0 (ou o dano recebido já em 0) ≥ PV máximo: morto.
- **Estabilizar:** só com 0 PV e morrendo; grava 3 sucessos e 0 falhas. O sistema não confere o teste de Medicina, a mesa decide.
  Dano depois disso recomeça a contagem com 1 falha (2 no crítico).
- **Descanso curto:** volta os espaços de pacto. Dados de vida gastos um a um: dado + Con, mínimo 1 PV
  (o total do bilhete já traz o mínimo).
- **Quem descansa:** descanso curto, longo e dado de vida exigem estar vivo e com 1 PV ou mais. Morto por exaustão 6
  não descansa: antes, a mesa baixa a exaustão.
- **Máximo de Vida que muda** (nível, Constituição, `pv_ajuste`): se sobe, a Vida atual fica como está; se cai abaixo
  da atual, a atual desce junto.
- **Descanso longo:** volta todos os PV, todos os dados de vida, todos os espaços, PV temporários a 0,
  exaustão −1, contagem de morte zerada.

### Classes

| Chave | Nome | Dado | Fixo | Salvaguardas | Principal | Conjuração |
|---|---|---|---|---|---|---|
| BARBARO | Bárbaro | 12 | 7 | for, con | for | — |
| BARDO | Bardo | 8 | 5 | des, car | car | cheia, car |
| BRUXO | Bruxo | 8 | 5 | sab, car | car | pacto, car |
| CLERIGO | Clérigo | 8 | 5 | sab, car | sab | cheia, sab |
| DRUIDA | Druida | 8 | 5 | int, sab | sab | cheia, sab |
| FEITICEIRO | Feiticeiro | 6 | 4 | con, car | car | cheia, car |
| GUERREIRO | Guerreiro | 10 | 6 | for, con | for **ou** des | — |
| LADINO | Ladino | 8 | 5 | des, int | des | — |
| MAGO | Mago | 6 | 4 | int, sab | int | cheia, int |
| MONGE | Monge | 8 | 5 | for, des | des **e** sab | — |
| PALADINO | Paladino | 10 | 6 | sab, car | for **e** car | meia, car |
| PATRULHEIRO | Patrulheiro | 10 | 6 | for, des | des **e** sab | meia, sab |

### Espaços por nível de conjurador (círculos 1 a 9)

1: 2 · 2: 3 · 3: 4,2 · 4: 4,3 · 5: 4,3,2 · 6: 4,3,3 · 7: 4,3,3,1 · 8: 4,3,3,2 · 9: 4,3,3,3,1 · 10: 4,3,3,3,2 ·
11–12: 4,3,3,3,2,1 · 13–14: 4,3,3,3,2,1,1 · 15–16: 4,3,3,3,2,1,1,1 · 17: 4,3,3,3,2,1,1,1,1 ·
18: 4,3,3,3,3,1,1,1,1 · 19: 4,3,3,3,3,2,1,1,1 · 20: 4,3,3,3,3,2,2,1,1

### Pacto (quantidade × círculo, por nível de Bruxo)
1: 1×1 · 2: 2×1 · 3–4: 2×2 · 5–6: 2×3 · 7–8: 2×4 · 9–10: 2×5 · 11–16: 3×5 · 17–20: 4×5

### Perícias (chave · nome · atributo · sigla)
acrobacia Acrobacia des ACR · adestrarAnimais Adestrar Animais sab ADE · arcanismo Arcanismo int ARC ·
atletismo Atletismo for ATL · atuacao Atuação car ATU · enganacao Enganação car ENG · furtividade Furtividade des
FUR · historia História int HIS · intimidacao Intimidação car ITM · intuicao Intuição sab ITU · investigacao
Investigação int INV · medicina Medicina sab MED · natureza Natureza int NAT · percepcao Percepção sab PER ·
persuasao Persuasão car PRS · prestidigitacao Prestidigitação des PRE · religiao Religião int REL ·
sobrevivencia Sobrevivência sab SOB

### Condições (só marcadas na ficha)
AGARRADO, AMEDRONTADO, ATORDOADO, CAIDO, CEGO, ENFEITICADO, ENVENENADO, IMPEDIDO, INCAPACITADO, INCONSCIENTE,
INVISIVEL, PARALISADO, PETRIFICADO, SURDO

### Escolas
ABJURACAO, ADIVINHACAO, CONJURACAO, ENCANTAMENTO, EVOCACAO, ILUSAO, NECROMANCIA, TRANSMUTACAO

## Banco

- `Sistema` ganha `DND_2024`.
- **`FichaDnd`** — `id, usuario_id, salaId, nome, especie, antecedente, for, des, con, int, sab, car, pv_atual,
  pv_maximo_cache, pv_ajuste(0), pv_temp(0), tipoArmadura(NENHUMA|LEVE|MEDIA|PESADA), armaduraBase(10),
  escudo(false), ca_bonus(0), iniciativa_bonus(0), deslocamento(Float, 9, em metros), inspiracao(false),
  exaustao(0), morteSucessos(0), morteFalhas(0), condicoes String[], proficiencias String[],
  especializacoes String[], salvaguardasExtras String[], espacosGastos Int[] (9 posições), pactoGastos(0),
  inventario?, avatarUrl?, createdAt, updatedAt`. `onDelete: Cascade` da sala, `@@index([salaId])`.
- **`FichaDndClasse`** — `id, fichaId, classe, nivel, subclasse(""), ordem, dadosVidaGastos(0)`;
  `@@unique([fichaId, classe])`; `ordem` 0 = classe inicial.
- **`FichaDndEntrada`** — `id, fichaId, tipo(MAGIA|CARACTERISTICA|TALENTO|ITEM), nome, descricao, favorito`;
  MAGIA: `circulo(0–9), escola, classe?, preparada, concentracao, ritual, dano?`; ITEM: `quantidade, sintonizado`;
  arma (ITEM com `tipoArma` CORPO_A_CORPO|DISTANCIA): `dano, danoExtra?, acuidade, proficiente, bonusMagico,
  margemCritico`. `@@index([fichaId, tipo])`.
- `Npc` ganha `ca Int?`. NPC deste sistema aceita `pv` e `ca`; os de Ordem Paranormal recusam `ca`.
- `Token` ganha `fichaDndId` (`onDelete: SetNull`); o CHECK `token_um_vinculo` passa a contar os quatro vínculos.

## API

`GET/POST /salas/:id/fichas` despacham pelo sistema da mesa (combate e tokens seguem sem mudar no cliente). O resto
é `/fichas-dnd/:id`. Permissão igual à de Ordem Paranormal: ver = qualquer membro (não membro → 404); editar =
dono da ficha ou mestre (senão 403). Toda escrita devolve `{ ficha }` e emite `ficha:atualizada { ficha }` com a
`FichaDnd` abaixo; apagar emite `token:removido` e `ficha:removida`.

| Rota | Corpo |
|---|---|
| `POST /salas/:id/fichas` | `nome, especie, antecedente, for..car, classes: [{ classe, nivel, subclasse }]`, `proficiencias?` |
| `GET /fichas-dnd/:id` · `DELETE /fichas-dnd/:id` | — |
| `PATCH /fichas-dnd/:id` | textos, atributos, `pv_ajuste, tipoArmadura, armaduraBase, escudo, ca_bonus, iniciativa_bonus, deslocamento, inspiracao, exaustao, condicoes, salvaguardasExtras, inventario`. PV **não** entra aqui |
| `PUT /fichas-dnd/:id/classes` | `{ classes: [{ classe, nivel, subclasse }] }` — a primeira é a inicial; preserva dados de vida gastos |
| `POST /fichas-dnd/:id/pericias` | `{ pericia, grau: 'NENHUM'\|'PROFICIENTE'\|'ESPECIALISTA' }` |
| `POST /fichas-dnd/:id/vida` | um só de `{ dano, critico? }`, `{ cura }`, `{ temporarios }` (inteiro ≥ 0) ou `{ estabilizar: true }` (fora do estado morrendo → `400`); `critico` só conta com 0 PV |
| `POST /fichas-dnd/:id/espacos` | `{ circulo: 1..9 \| 'pacto', gastos }` |
| `POST /fichas-dnd/:id/descanso` | `{ tipo: 'curto'\|'longo' }` |
| `POST /fichas-dnd/:id/entradas` · `PATCH`/`DELETE .../entradas/:entradaId` | campos do tipo; campo de outro tipo → 400 |
| `PUT`/`DELETE /fichas-dnd/:id/avatar` | igual à ficha de Ordem Paranormal |

Limites: os de `lib/limites.ts` (40 fichas por mesa, 100 entradas por ficha, nomes de 100, descrição de 4000,
inventário de 10000). Escritas que leem e regravam (perícia, vida, espaços, descanso, classes, morte, dado de vida)
rodam em transação com `travar(tx, 'ficha-dnd:' + id)`: dois cliques juntos não se perdem.

### Socket
`rolagem:teste { fichaId, tipo, ..., vantagem?: 'vantagem'|'desvantagem' }`, despachado pelo sistema da mesa:
`pericia`/`atributo`/`salvaguarda` + `nome` (chave) · `iniciativa` · `morte` · `dadoVida` + `dado` (6|8|10|12) ·
`ataque`/`dano`/`critico` + `entradaId` · `ataqueMagico` + `classe`. `dano` e `critico` valem também para magia com
`dano`. `morte` e `dadoVida` alteram a ficha: gravam e emitem `ficha:atualizada`. Só rola quem pode editar.
`Rolagem` ganha dois opcionais: `natural?: 'critico' | 'falha'` (ataque com 20 ou 1 natural) e `teste.vantagem?`. O
d20 que atinge a margem da arma sem ser 20 usa o `ameacaCritico` que já existia. Aqui `teste.d20` é 1 ou 2, nunca −1.
`turno:rolarIniciativa` e `turno:iniciar` aceitam estas fichas como `FICHA`.

### Token
A API devolve o token desta ficha **no mesmo formato** do de Ordem Paranormal: `fichaId` e
`ficha: { id, nome, usuario_id, avatarUrl, pv_atual, pv_maximo_cache }`. O mapa não sabe qual é o sistema.

### `FichaDnd` como sai da API

```ts
type AtributoDnd = 'for' | 'des' | 'con' | 'int' | 'sab' | 'car'
type ClasseDnd = 'BARBARO' | 'BARDO' | 'BRUXO' | 'CLERIGO' | 'DRUIDA' | 'FEITICEIRO' | 'GUERREIRO' | 'LADINO' | 'MAGO' | 'MONGE' | 'PALADINO' | 'PATRULHEIRO'
type GrauPericia = 'NENHUM' | 'PROFICIENTE' | 'ESPECIALISTA'

type FichaDnd = {
  id: string; usuario_id: string; salaId: string; nome: string; especie: string; antecedente: string
  for: number; des: number; con: number; int: number; sab: number; car: number
  pv_atual: number; pv_maximo_cache: number; pv_ajuste: number; pv_temp: number
  tipoArmadura: 'NENHUMA' | 'LEVE' | 'MEDIA' | 'PESADA'; armaduraBase: number; escudo: boolean
  ca_bonus: number; iniciativa_bonus: number; deslocamento: number; inspiracao: boolean; exaustao: number
  morteSucessos: number; morteFalhas: number; condicoes: string[]; salvaguardasExtras: AtributoDnd[]
  proficiencias: string[]; especializacoes: string[]
  inventario: string | null; avatarUrl: string | null; createdAt: string
  classes: { classe: ClasseDnd; nivel: number; subclasse: string }[] // a primeira é a inicial
  entradas: EntradaDnd[]
  // Tudo daqui para baixo é calculado no servidor; a tela só exibe.
  calculado: {
    nivel: number; proficiencia: number
    modificadores: Record<AtributoDnd, number>
    salvaguardas: { atributo: AtributoDnd; proficiente: boolean; daClasse: boolean; bonus: number }[]
    pericias: { chave: string; nome: string; atributo: AtributoDnd; grau: GrauPericia; bonus: number }[]
    ca: number; iniciativa: number; percepcaoPassiva: number; deslocamento: number
    conjuracao: { classe: ClasseDnd; atributo: AtributoDnd; cd: number; ataque: number }[]
    espacos: { circulo: number; total: number; gastos: number }[] // só círculos com total > 0
    pacto: { circulo: number; total: number; gastos: number } | null
    dadosDeVida: { dado: number; total: number; gastos: number }[] // agrupados pelo dado
    estado: 'ATIVO' | 'CAIDO' | 'ESTAVEL' | 'MORTO'
    avisosMulticlasse: string[]
  }
}
type EntradaDnd = {
  id: string; tipo: 'MAGIA' | 'CARACTERISTICA' | 'TALENTO' | 'ITEM'; nome: string; descricao: string; favorito: boolean
  circulo: number | null; escola: string | null; classe: ClasseDnd | null
  preparada: boolean; concentracao: boolean; ritual: boolean
  quantidade: number | null; sintonizado: boolean
  tipoArma: 'CORPO_A_CORPO' | 'DISTANCIA' | null; dano: string | null; danoExtra: string | null
  acuidade: boolean; proficiente: boolean; bonusMagico: number | null; margemCritico: number | null
  // Calculados: ataque só em arma; dano/danoCritico em arma e em magia com dano.
  rolagem: { ataque: number | null; atributo: AtributoDnd | null; dano: string; danoCritico: string } | null
}
```

Os bônus de `calculado` já incluem a exaustão.

## Tela

Tema = classe `mundo-fantasia` na raiz da mesa, que **redefine as variáveis de cor** (`--color-arquivo-*`,
`--color-kraft-*`, `--color-papel-*`, `--color-carimbo-*`, fontes) dentro dela. Os componentes compartilhados não mudam de
classe. Direção: mesa de taverna à noite; pedra e madeira escuras, latão gasto, pergaminho, tinta sépia, lacre de cera.
- **Joias** = espaços de magia (cheia = disponível). **Tochas** = salvaguardas contra a morte (sucesso acesa).
  **Rosa dos ventos** = mapa vazio. Só onde informam algo; nada de textura pesada, brilho ou fonte gótica ilegível.
- Desenhos próprios em SVG. Contraste ≥ 4,5:1, foco visível, `prefers-reduced-motion`.
- Regras da casa que continuam valendo: carimbo/lacre só para estado, nada calculado na tela, erro sempre visível,
  spinner depois de 300 ms, confirmação ao apagar.
