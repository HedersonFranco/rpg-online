export const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3333'
const CHAVE_TOKEN = 'rpg-online.token'

export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export function lerToken(): string | null {
  try {
    return localStorage.getItem(CHAVE_TOKEN)
  } catch {
    return null
  }
}

export function salvarToken(token: string) {
  try {
    localStorage.setItem(CHAVE_TOKEN, token)
  } catch {
    // storage indisponível (modo privado, bloqueio do navegador) — a sessão vale só até o reload
  }
}

export function limparToken() {
  try {
    localStorage.removeItem(CHAVE_TOKEN)
  } catch {
    // idem salvarToken
  }
}

// Trocar a senha invalida o token `usado` um instante antes de o novo chegar a este navegador. Por isso, antes de dar
// a sessão por encerrada, espera até 1 s. true: já há outro token guardado, é só repetir com ele.
export async function chegouTokenNovo(usado: string | null): Promise<boolean> {
  for (let i = 0; i < 10 && lerToken() === usado; i++) await new Promise((r) => setTimeout(r, 100))
  const atual = lerToken()
  return atual !== null && atual !== usado
}

let aoExpirarSessao: (() => void) | null = null

export function registrarAoExpirarSessao(callback: (() => void) | null) {
  aoExpirarSessao = callback
}

export function mensagemDeErro(erro: unknown): string {
  if (erro instanceof Error) return erro.message
  return 'Algo deu errado. Tente novamente.'
}

export async function api<T>(caminho: string, opcoes: { method?: string; body?: unknown } = {}): Promise<T> {
  // O login não leva token: senha errada ali é 401 e apagaria a sessão que outra aba abriu neste navegador.
  const token = caminho === '/auth/login' ? null : lerToken()
  // FormData (upload) vai cru: o navegador monta o multipart e o boundary do Content-Type.
  const ehFormulario = opcoes.body instanceof FormData

  let resposta: Response
  try {
    resposta = await fetch(BASE_URL + caminho, {
      method: opcoes.method ?? 'GET',
      headers: {
        ...(opcoes.body !== undefined && !ehFormulario ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: opcoes.body === undefined ? undefined : ehFormulario ? (opcoes.body as FormData) : JSON.stringify(opcoes.body),
    })
  } catch {
    throw new ApiError(
      'Não foi possível conectar ao servidor. Verifique sua conexão ou tente novamente em instantes.',
      0,
    )
  }

  if (resposta.status === 204) return undefined as T

  const dados = await resposta.json().catch(() => null)

  if (!resposta.ok) {
    if (resposta.status === 401) {
      if (token && (await chegouTokenNovo(token))) return api<T>(caminho, opcoes)
      // Também vale sem token (outra aba encerrou a sessão). Mas nunca apaga um token que não foi o recusado,
      // como o de quem entrou em outra aba enquanto aqui a senha do login estava errada.
      if ((lerToken() ?? token) === token) aoExpirarSessao?.()
    }
    throw new ApiError(dados?.error ?? `Erro inesperado do servidor (${resposta.status}).`, resposta.status)
  }

  return dados as T
}
