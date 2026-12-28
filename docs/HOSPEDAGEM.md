# Hospedagem

Como pôr o site no ar num servidor só, com o que está em `deploy/`. Escrito para ser seguido na ordem.

> **Antes de divulgar o endereço:** a política de privacidade e os textos da apresentação bloqueiam o lançamento (ver [LANCAMENTO.md](LANCAMENTO.md)). O cadastro é aberto: quem tiver o endereço cria conta, mesmo num teste só com amigos.
>
> **Antes de publicar:** falta uma revisão de segurança do `deploy/`. O funcionamento, a recuperação e o vídeo foram testados em 27/12/2026; a segurança não teve revisão própria.

## O que sobe

| Peça | Para quê |
|---|---|
| `web` (Caddy) | Entrega o site, cuida do HTTPS sozinho e repassa a API |
| `api` | O backend. Não fica exposta: só o Caddy fala com ela |
| `postgres` | O banco. Sem porta aberta para fora |
| `migracao` | Atualiza as tabelas e termina, antes de a API subir |
| `coturn` | Repassa o vídeo de quem está em rede que não aceita conexão direta (4G, empresa) |
| `copia` | Uma vez por dia, cifra o banco e as imagens e envia para outro lugar. Guarda 30 dias |

Por que um servidor só: o combate vive na memória da API e as imagens, no disco. Duas cópias da API não se enxergariam, e uma plataforma que "dorme" apagaria o combate.

## 1. Contratar

**Servidor:** Linux (Ubuntu ou Debian), 2 vCPU, 4 GB de memória ou mais, IP público próprio, no Brasil.

Preços lidos em 27/12/2026; confira o total no carrinho.

| Opção | O que é | Por mês |
|---|---|---|
| **Hostinger KVM 2** (recomendada) | 8 GB, 100 GB de disco, 8 TB de tráfego; passou disso, fica lento, sem cobrar a mais. Pix e boleto | R$ 59,99 no 1º mês e R$ 108,99 depois; ou R$ 599,88 por 12 meses, renovando a R$ 88,99/mês |
| **AWS Lightsail 4 GB** (reserva) | São Paulo, 80 GB, 2 TB de tráfego; o excedente custa US$ 0,15 por GB. Sem contrato longo | US$ 24 (R$ 136 a R$ 153) |

- Na Hostinger, **troque a localização para Brasil** no carrinho: veio marcado Boston.
- **Locaweb não serve:** o contrato (cláusula 5.15.1) proíbe jogo multiusuário on-line.
- Comece por um mês ou use o prazo de reembolso para testar o vídeo entre duas redes.

**Domínio:** `.com.br` no Registro.br, R$ 40 por ano.

**Lugar das cópias:** um armazenamento compatível com S3, em **outra empresa**, para um problema no servidor não levar as cópias junto. Backblaze B2 ou Cloudflare R2: até 10 GB de graça, centavos de dólar depois. Crie um *bucket* privado e uma chave que só acesse esse bucket (ler, gravar, listar e apagar).

**Envio de email (só para "Esqueci a senha"):** qualquer serviço com SMTP serve. Sugestão: [Resend](https://resend.com/pricing), de graça até 100 emails por dia e 3.000 por mês (lido em 27/12/2026). Confirme o seu domínio no painel dele, crie uma chave e preencha no `.env`:

```
SMTP_URL=smtps://resend:SUA_CHAVE@smtp.resend.com:465
EMAIL_REMETENTE=naoresponda@seudominio.com.br
```

Dá para subir o site sem isso: a tela avisa que a recuperação está desligada, e você gera a senha pelo comando do "Dia a dia".

## 2. Endereços (DNS)

Três registros do tipo **A**, todos para o IP do servidor:

| Nome | Uso |
|---|---|
| `seudominio.com.br` | o site |
| `api.seudominio.com.br` | a API |
| `turn.seudominio.com.br` | o vídeo |

O serviço de email pede mais alguns registros, que ele mostra no painel. Sem eles, os emails não saem ou caem no spam.

Não crie registro **AAAA** (IPv6): por ele, todos os visitantes poderiam dividir o mesmo limite de tentativas de login. `www` não é atendido. Faça isto antes do passo 5: o HTTPS só sai quando os endereços já apontam para o servidor.

## 3. Portas

No firewall do **painel do provedor**, libere só a entrada de:

| Porta | Uso |
|---|---|
| 22/tcp | acesso ao servidor (de preferência só do seu IP) |
| 80/tcp, 443/tcp, 443/udp | o site e a API |
| 3478/tcp, 3478/udp | o vídeo |
| 49160 a 49659/udp | o vídeo |

Use o do painel, e não só o `ufw`: o Docker abre as portas dele por cima do `ufw`.

## 4. Preparar o servidor

1. Entre por SSH com chave, não com senha.
2. Instale o Git e o Docker com o plugin Compose, pelo [repositório oficial do Docker](https://docs.docker.com/engine/install/). Se não entrar como `root`, ponha `sudo` na frente dos comandos `docker` e `bash` deste guia.
3. Baixe o projeto e crie o arquivo de configuração:

```bash
git clone https://github.com/HedersonFranco/rpg-online.git
cd rpg-online/deploy
cp .env.example .env
chmod 600 .env
```

4. Gere quatro segredos, rodando isto quatro vezes, e ponha um em cada: `POSTGRES_PASSWORD`, `JWT_SECRET`, `TURN_SECRET` e `COPIA_SENHA`.

```bash
openssl rand -hex 32
```

5. Preencha o resto com `nano .env`. Cada linha tem a explicação em cima. Rode `ip -4 addr`: se o IP público não aparecer ali (na AWS não aparece), preencha também `SERVIDOR_IP_PRIVADO`; sem isso, parte dos vídeos não conecta.
6. **Guarde uma cópia do `.env` fora do servidor**, num gerenciador de senhas. Sem `COPIA_SENHA`, as cópias de segurança não abrem nunca mais.

`COPIA_AVISO_URL` é opcional, mas recomendo: um serviço de monitoramento de tarefas manda email quando a cópia do dia não acontece. Sem ele, a falha só aparece para quem entra no servidor.

## 5. Pôr no ar

```bash
docker compose up -d --build --wait
```

Leva alguns minutos. Só termina sem erro depois de a API responder e de a primeira cópia chegar ao destino. Confira:

```bash
docker compose ps
curl https://api.seudominio.com.br/health
```

O segundo tem de responder `{"status":"ok"}`.

**Se passar de 10 minutos ou der erro**, veja o motivo em outro terminal, na mesma pasta:

```bash
docker compose logs --tail 30 migracao api copia web
```

- **Cópia:** com chave ou endereço errado, a espera passa de 13 minutos antes do erro. O site sobe mesmo assim. Corrija o `.env` e repita o comando do começo do passo; se o armazenamento só tinha caído, rode `docker compose exec copia copiar`.
- **HTTPS que não sai:** confira o DNS (passo 2) e as portas (passo 3) e rode `docker compose restart web`.

**Teste antes de chamar alguém:** crie uma conta, peça a recuperação de senha e veja se o email chega (e se não cai no spam). Depois crie uma mesa, envie um mapa e ligue a câmera com outra pessoa **em outra rede** (uma no wifi, outra no 4G). Esse é o único critério da Etapa 10 que nunca foi verificado.

## Dia a dia

Tudo dentro de `rpg-online/deploy`.

| Para | Comando |
|---|---|
| Atualizar (copia os dados antes; se falhar, diz como voltar) | `bash atualizar.sh` |
| Ver a última cópia | `docker compose exec copia restic snapshots --latest 1` |
| Copiar agora | `docker compose exec copia copiar` |
| Listar as cópias / voltar para uma | `bash restaurar.sh` / `bash restaurar.sh ID` |
| Gerar senha nova sem email (também encerra as sessões da pessoa) | `docker compose exec api npx tsx scripts/redefinir-senha.ts email@exemplo.com` |
| Ver erros | `docker compose logs --tail 50 migracao api copia web` |
| Liberar espaço das construções antigas | `docker builder prune` |

- Atualize fora do horário das mesas: a API reinicia, os jogadores reconectam sozinhos e **o combate em andamento se perde** (a tela avisa).
- Restaurar apaga tudo o que mudou depois daquela cópia. O script pede confirmação.
- Uma vez por mês, veja se a última cópia é de hoje e atualize o sistema do servidor.

## Se o servidor se perder

Contrate outro e refaça os passos 2 a 4 com o **mesmo `.env`** (trocando `SERVIDOR_IP`). **Não rode o passo 5:** ele faria uma cópia do banco vazio, e isso começaria a empurrar as cópias boas para fora. No lugar dele, volte os dados, o que também põe o site no ar:

```bash
docker compose build
bash restaurar.sh
bash restaurar.sh ID
```

O segundo comando lista as cópias; use no terceiro o ID da mais recente.

## O que saber para a política de privacidade

- As cópias guardam os dados por 30 dias, cifrados. Quem apaga a conta some do site na hora e das cópias em até 30 dias (as 7 últimas ficam mesmo mais velhas, se as cópias pararem).
- O servidor não grava registro de acesso (IP e horário das visitas). Pergunte na revisão jurídica se o Marco Civil exige guardá-lo no seu caso.
- Quem pede a recuperação de senha tem o email entregue ao serviço de envio, que pode ficar fora do Brasil. Diga na política qual serviço é.
- Com o `coturn` no ar, o vídeo não consulta mais o Google. As pessoas da mesa ainda podem ver o IP umas das outras.

## Limites conhecidos

- O vídeo pelo `coturn` usa a porta 3478, sem TLS. Rede de empresa que só libera a 443 pode ficar sem vídeo; mapa, chat e fichas funcionam.
- Trocar o Postgres 16 por 17 exige copiar, apagar o volume do banco e restaurar (comentário no `compose.yml`).
- Cabem perto de 8 mesas cheias com todo o vídeo repassado (estimativa pela quantidade de portas, não medido). A maioria das conexões é direta e não passa por ele.
- Voltar o código para uma versão anterior não desfaz mudança no banco: aí é preciso restaurar também os dados. O `atualizar.sh` explica.

## Conferir os arquivos sem servidor

`bash deploy/testar.sh` sobe o conjunto no Docker com valores de mentira e confere HTTPS, cabeçalhos, vídeo, cópia e restauração. Roda também em cada PR.
