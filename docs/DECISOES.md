# Decisões de 24/12/2026

Fechadas por cinco agentes a pedido do Hederson: três especialistas (produto, engenharia, qualidade) propuseram, um cético conferiu no código e contestou, um decidiu. O Hederson pode reabrir qualquer uma.
**Decidido não é feito:** o que já está pronto aparece no `CLAUDE.md` e em `REQUISITOS.md`.

## Para fazer agora

| Decisão | Por quê | Sessão |
|---|---|---|
| Quinta edição: salvaguarda contra a morte e dado de vida rolados pelo mestre ficam **abertos** para a mesa. O resto do que ele rola segue em segredo | A ficha atualizada já revelava o resultado; o jogador via o efeito sem ver o dado | Mesa ✅ |
| Quinta edição: ação **Estabilizar** (3 sucessos, 0 falhas) | As falhas antigas ficavam gravadas: estabilizado por Medicina com 2 falhas, o personagem morria com 1 de dano | Mesa ✅ |
| Token selecionado e movido pelo **teclado** | Hoje só funciona com mouse ou toque | Mesa ✅ |
| Iniciar combate: quantidade por NPC e iniciativa obrigatória | Iniciativa em branco virava 0 sem aviso | Mesa ✅ |
| Mesa presa em "Reconectando": tentar de novo; quem foi removido volta para a lista | O erro só trocava o rótulo e nada tentava outra vez | Mesa ✅ |
| Fotos redesenhadas no navegador antes do envio (até 1024 px) | Foto de celular pode levar a localização de quem tirou | Mesa ✅ |
| **CI** em cada PR: testes, lint, build e testes de API com Postgres | Não havia conferência automática | Infra ✅ |
| CORS, `trust proxy` e endereço da API por variável; `/health` consulta o banco | Atrás de um proxy, o site inteiro dividiria 10 logins por minuto | Infra ✅ |
| Fontes servidas pelo próprio site | Cada visita entregava o IP ao Google | Infra ✅ |
| **Apagar a conta**, com senha: as mesas da pessoa somem; nas dos outros, fichas e montarias passam para o dono da mesa, a foto da ficha sai e as mensagens são apagadas | LGPD; bloqueia o lançamento | Conta ✅ |
| Trocar a senha logado; script de redefinição para rodar no servidor | Quem esquece a senha perde tudo | Conta ✅ |
| O participante pode **sair da mesa** sozinho; as fichas ficam | Só o dono conseguia tirar alguém | Conta ✅ |
| RPG II: avisar **antes** de criar a mesa que ainda não há ficha | O aviso só aparecia depois, quando o sistema já não muda | Conta ✅ |
| Um teste de tela com duas pessoas (`@playwright/test`, só desenvolvimento) e auditoria de acessibilidade no Edge | Permissão, tempo real e tela só eram conferidos à mão | Tela ✅ |

✅ = na main (Tela em 27/12/2026; as outras em 24/12/2026). Ordem: Infra e Mesa em paralelo; Conta depois de Infra; Tela por último.

## Só o Hederson

- **Bloqueiam o lançamento:** texto da política de privacidade (com revisão jurídica e email de contato; os fatos conferidos no código estão na descrição do [PR 12](https://github.com/HedersonFranco/rpg-online/pull/12)) e textos da apresentação, que ainda não falam da quinta edição.
- Contratar a hospedagem e publicar. Os arquivos estão prontos em `deploy/` (27/12/2026): um servidor virtual único, com Docker Compose, HTTPS automático, API em subdomínio, Postgres sem porta pública, coturn e cópia diária cifrada para fora. Passo a passo, provedores e preços em [HOSPEDAGEM.md](HOSPEDAGEM.md). O combate fica em memória e as imagens em disco, então não serve plataforma que dorme ou multiplica processos.
- Antes de publicar, uma revisão de segurança do `deploy/` (em 27/12/2026 ela foi interrompida e não aconteceu).
- Testar Safari, vídeo no Firefox em outro computador, vídeo entre duas redes, ouvir o fluxo com o Narrador (roteiro no [PR 14](https://github.com/HedersonFranco/rpg-online/pull/14)) e comparar uma ficha com o C.R.I.S.
- Perguntar ao licenciante sobre o selo num produto que também atende a quinta edição e sobre código escrito com IA.
- Tornar o CI obrigatório para merge nas configurações do GitHub.

## Não agora

- **Antes de abrir o cadastro ao público:** cota de disco (uma conta pode chegar a cerca de 1,8 GB), derrubar sessões antigas ao trocar a senha, recuperação de senha por email.
- **No teste fechado:** medir de novo RNF01 a RNF04, com a ficha da quinta edição.
- **Só se fizer falta:** dividir o pacote do frontend (se a mesa passar de 3 s a 10 Mbps), transferir a mesa para outro dono, exportar dados por botão.
- **Não fazer:** mudar participantes com o combate em andamento, esconder o Crítico em magia de salvaguarda, travar o dado de vida fora do descanso.
