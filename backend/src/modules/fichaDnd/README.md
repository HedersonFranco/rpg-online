# Módulo fichaDnd

Fichas da quinta edição (mesa `DND_2024`). O contrato — regras, campos, JSON e eventos — é `docs/DND.md`; aqui fica o que é deste módulo. As contas são do motor (`engine/dnd`), que não conhece banco nem HTTP.

## Rotas

`POST`/`GET /salas/:id/fichas` são as mesmas de Ordem Paranormal: `ficha.controller.ts` escolhe o service pelo sistema da mesa. O resto em `/fichas-dnd` (`server.ts`). Todas exigem autenticação. Fora `GET` e `DELETE` da ficha, tudo devolve `{ ficha }`.

| Método | Caminho | Quem pode | O que faz |
|---|---|---|---|
| POST | `/salas/:id/fichas` | membro da mesa | Cria com Vida cheia (201). |
| GET | `/salas/:id/fichas` | membro da mesa | Lista. |
| GET | `/fichas-dnd/:id` | membro da mesa | Uma ficha. |
| PATCH | `/fichas-dnd/:id` | dono ou mestre | Textos, atributos, defesa, exaustão, condições... Recusa PV (`400`), ignora `avatarUrl`. |
| DELETE | `/fichas-dnd/:id` | dono ou mestre | Apaga a ficha, a foto e os tokens dela (204). |
| PUT | `/fichas-dnd/:id/classes` | dono ou mestre | Troca a lista inteira; a primeira é a inicial. |
| POST | `/fichas-dnd/:id/pericias` | dono ou mestre | Grau de uma perícia. |
| POST | `/fichas-dnd/:id/vida` | dono ou mestre | Um só de `dano`, `cura`, `temporarios` (0 a 999) ou `estabilizar: true`. Com `dano`, `critico: true` conta duas falhas em quem está com 0 PV. `estabilizar` só vale para quem está morrendo (senão `400`) e zera as falhas. |
| POST | `/fichas-dnd/:id/espacos` | dono ou mestre | Quantos espaços do círculo (ou do pacto) estão gastos. |
| POST | `/fichas-dnd/:id/descanso` | dono ou mestre | `curto` ou `longo`. |
| POST · PATCH · DELETE | `/fichas-dnd/:id/entradas[/:entradaId]` | dono ou mestre | Magias, características, talentos e itens. |
| PUT · DELETE | `/fichas-dnd/:id/avatar` | dono ou mestre | Foto (multipart, campo `imagem`, até 2MB). |

`400` campo inválido ou regra que não deixa agora; `403` membro sem permissão; `404` ficha inexistente, de outro sistema, ou de mesa de que a pessoa não participa.

## Regras

- **Toda escrita passa por `alterar()`**: permissão, trava `ficha-dnd:<id>`, releitura dentro da transação, mudança e `ficha:atualizada`. É o que impede dois cliques de se perderem. Validação também roda lá dentro, depois da permissão.
- **Validação em `fichaDnd.validacao.ts`**, uma tabela de leitores (campo → função que devolve o valor ou lança 400). Campo novo no PATCH = uma linha nela.
- Faixas que o contrato não fixa: `pv_ajuste` ±500; `ca_bonus`, `iniciativa_bonus` e `bonusMagico` ±50; `armaduraBase` 0–30; `deslocamento` 0–300; `quantidade` 0–9999 (padrão 1); `margemCritico` 2–20 (padrão 20); subclasse até 100 caracteres.
- Máximo de Vida recalculado quando mudam classes, Constituição ou `pv_ajuste`. Se cai, a Vida atual desce junto; se sobe, a atual fica como estava (igual à ficha de Ordem Paranormal).
- `espacosGastos` e `pactoGastos` não saem na resposta: vêm em `calculado`, já limitados ao total.
- Trocar a foto conta no teto de 150 MB de imagens da mesa, já descontando a antiga (`garantirEspaco()`); acima → `400`.
- Entrada: campo de outro tipo → `400`; valor vazio, nulo ou `false` conta como "não mandou". `tipoArma: null` deixa de ser arma e limpa o resto dela.
- Morte e dado de vida (socket) rolam e gravam dentro da mesma trava. As duas vão para a mesa toda mesmo quando o mestre rola: mudam a ficha, que todos veem. O resto que o mestre rola da ficha segue em segredo.

## Dependências

`engine/dnd`, `engine/rolagem.ts`, `lib/limites.ts`, `lib/armazenamento.ts`, `modules/sala` (acesso), `modules/ficha` (`garantirAutorizacaoEdicao`, `validarIdsDeFichas`), `sockets/emissor.ts`. Usado por `ficha.controller.ts` e `sockets/salaSocket.ts` (`rolarDaFicha`, `montarIniciativas`).

## Testes

`fichaDnd.validacao.test.ts` (leitura do pedido), os do motor em `engine/dnd` e `testes/espaco.test.ts` (a foto no teto de imagens da mesa). Em 22/12/2026, 227 verificações pela API e pelo socket com três contas: cada rota e cada tipo de rolagem, `403`/`404` em todas as escritas, 20 danos e 6 dados de vida simultâneos sem perda, limites de 40 fichas e 100 entradas sob pedidos simultâneos, foto apagada do disco, token no mesmo formato nas saídas REST e socket, e o fluxo de uma mesa de Ordem Paranormal.
