import 'dotenv/config'

// Variáveis que decidem se o servidor pode subir. Valor errado lança aqui, na partida, em vez de
// virar um servidor aberto demais ou quebrado em produção. Explicação de cada uma: .env.example.
type Env = Record<string, string | undefined>

// Quais sites podem ler as respostas da API pelo navegador. Não barra WebSocket: lá quem protege é o token.
export function lerCorsOrigin(env: Env): '*' | string[] {
  const origens = (env.CORS_ORIGIN ?? '').split(',').map((o) => o.trim()).filter(Boolean)
  if (origens.length === 0) {
    if (env.NODE_ENV === 'production') {
      throw new Error('CORS_ORIGIN ausente: em produção, informe o endereço do site (ex.: https://seudominio.com) — veja .env.example')
    }
    return '*'
  }
  // O navegador manda a origem pura; com barra no fim ou caminho, a comparação nunca bateria.
  const invalida = origens.find((o) => !URL.canParse(o) || new URL(o).origin !== o)
  if (invalida) {
    throw new Error(`CORS_ORIGIN inválida: "${invalida}" — use só protocolo, domínio e porta, sem barra no fim (ex.: https://seudominio.com)`)
  }
  return origens
}

// Quantos proxies há na frente. Só número: com `true`, o Express aceitaria o IP que o cliente
// escrevesse no X-Forwarded-For, e o limite de tentativas de /auth deixaria de valer.
export function lerTrustProxy(env: Env): number {
  const valor = env.TRUST_PROXY?.trim() || '0'
  if (!/^\d+$/.test(valor)) {
    throw new Error(`TRUST_PROXY inválido: "${valor}" — use o número de proxies na frente do servidor (0 se não houver)`)
  }
  return Number(valor)
}

// TURN do vídeo entre redes restritivas. Opcional: sem TURN_URL, só STUN.
export function lerTurn(env: Env): { urls: string[]; segredo: string } | null {
  const urls = (env.TURN_URL ?? '').split(',').map((u) => u.trim()).filter(Boolean)
  if (urls.length === 0) return null
  // Uma URL malformada faz o navegador recusar a lista inteira: ninguém teria vídeo, nem por STUN.
  const invalida = urls.find((u) => !/^turns?:[^\s/?:]+(:\d+)?(\?transport=(udp|tcp))?$/.test(u))
  if (invalida) {
    throw new Error(`TURN_URL inválida: "${invalida}" — use o formato turn:turn.seudominio.com:3478?transport=udp`)
  }
  const segredo = env.TURN_SECRET ?? ''
  if (segredo.length < 32) {
    throw new Error('TURN_SECRET ausente ou curto demais (mínimo 32 caracteres; obrigatório com TURN_URL) — veja .env.example')
  }
  return { urls, segredo }
}

// Envio de email ("Esqueci a senha"). Opcional, mas as duas variáveis andam juntas. As mensagens não repetem a
// SMTP_URL: ela traz a senha do serviço de envio, e este erro vai para o log.
export function lerEmail(env: Env): { url: string; remetente: string } | null {
  const url = env.SMTP_URL?.trim() ?? ''
  const remetente = env.EMAIL_REMETENTE?.trim() ?? ''
  if (!url && !remetente) return null
  if (!url || !remetente) {
    throw new Error(`${url ? 'EMAIL_REMETENTE' : 'SMTP_URL'} ausente: SMTP_URL e EMAIL_REMETENTE só valem juntas — veja .env.example`)
  }
  if (!URL.canParse(url) || !['smtp:', 'smtps:'].includes(new URL(url).protocol) || !new URL(url).hostname) {
    throw new Error('SMTP_URL inválida — use o formato smtps://usuario:senha@servidor:465 ou smtp://usuario:senha@servidor:587')
  }
  if (!/^([^<>]*<[^\s@<>]+@[^\s@<>]+>|[^\s@<>]+@[^\s@<>]+)$/.test(remetente)) {
    throw new Error(`EMAIL_REMETENTE inválido: "${remetente}" — use um endereço (ex.: naoresponda@seudominio.com)`)
  }
  return { url, remetente }
}

// Endereço do site, para o link do email: a primeira origem de CORS_ORIGIN.
export function lerSite(env: Env): string {
  const origens = lerCorsOrigin(env)
  return origens === '*' ? 'http://localhost:5173' : origens[0]!
}

export function exigirDatabaseUrl(env: Env): void {
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL ausente — veja .env.example')
}
