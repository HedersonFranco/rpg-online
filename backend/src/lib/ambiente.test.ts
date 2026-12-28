import { describe, it, expect } from 'vitest'
import { exigirDatabaseUrl, lerCorsOrigin, lerEmail, lerSite, lerTrustProxy, lerTurn } from './ambiente.js'

describe('lerCorsOrigin', () => {
  it('lista separada por vírgula, com espaços', () => {
    expect(lerCorsOrigin({ CORS_ORIGIN: 'https://a.com, http://localhost:5173 ,' })).toEqual(['https://a.com', 'http://localhost:5173'])
  })

  it('ausente ou vazia: aberta só fora de produção', () => {
    expect(lerCorsOrigin({})).toBe('*')
    expect(lerCorsOrigin({ CORS_ORIGIN: '' })).toBe('*')
    expect(() => lerCorsOrigin({ NODE_ENV: 'production' })).toThrow('CORS_ORIGIN ausente')
    expect(() => lerCorsOrigin({ NODE_ENV: 'production', CORS_ORIGIN: ' , ' })).toThrow('CORS_ORIGIN ausente')
  })

  it.each(['*', 'a.com', 'https://a.com/', 'https://a.com/app', 'null'])('"%s" não é origem pura', (origem) => {
    expect(() => lerCorsOrigin({ CORS_ORIGIN: `https://ok.com,${origem}` })).toThrow('CORS_ORIGIN inválida')
  })
})

describe('lerTrustProxy', () => {
  it('número de saltos, 0 por padrão', () => {
    expect(lerTrustProxy({})).toBe(0)
    expect(lerTrustProxy({ TRUST_PROXY: '' })).toBe(0)
    expect(lerTrustProxy({ TRUST_PROXY: '2' })).toBe(2)
  })

  it.each(['true', 'false', '-1', '1.5', 'loopback', '10.0.0.1'])('"%s" impede de subir', (valor) => {
    expect(() => lerTrustProxy({ TRUST_PROXY: valor })).toThrow('TRUST_PROXY inválido')
  })
})

describe('lerTurn', () => {
  const TURN_SECRET = 'x'.repeat(32)

  it('sem TURN_URL, sem TURN; com vírgulas, vira lista', () => {
    expect(lerTurn({})).toBeNull()
    expect(lerTurn({ TURN_URL: '', TURN_SECRET })).toBeNull()
    expect(lerTurn({ TURN_URL: 'turn:t.com:3478?transport=udp, turns:t.com,', TURN_SECRET })).toEqual({
      urls: ['turn:t.com:3478?transport=udp', 'turns:t.com'],
      segredo: TURN_SECRET,
    })
  })

  it('TURN_URL sem segredo, ou com segredo curto, impede de subir', () => {
    expect(() => lerTurn({ TURN_URL: 'turn:t.com' })).toThrow('TURN_SECRET ausente ou curto')
    expect(() => lerTurn({ TURN_URL: 'turn:t.com', TURN_SECRET: 'x'.repeat(31) })).toThrow('TURN_SECRET ausente ou curto')
  })

  it.each(['t.com:3478', 'turn://t.com', 'turn::3478', 'stun:t.com', 'turn:t.com?transport=tls'])('"%s" não é URL de TURN', (url) => {
    expect(() => lerTurn({ TURN_URL: `turn:ok.com,${url}`, TURN_SECRET })).toThrow('TURN_URL inválida')
  })
})

describe('lerEmail', () => {
  const url = 'smtps://u:segredo@smtp.com:465'

  it('as duas ou nenhuma', () => {
    expect(lerEmail({})).toBeNull()
    expect(lerEmail({ SMTP_URL: '', EMAIL_REMETENTE: ' ' })).toBeNull()
    expect(lerEmail({ SMTP_URL: url, EMAIL_REMETENTE: 'a@b.com' })).toEqual({ url, remetente: 'a@b.com' })
    expect(lerEmail({ SMTP_URL: 'smtp://s.com:587', EMAIL_REMETENTE: 'RPG Online <a@b.com>' })?.remetente).toBe('RPG Online <a@b.com>')
    expect(() => lerEmail({ SMTP_URL: url })).toThrow('EMAIL_REMETENTE ausente')
    expect(() => lerEmail({ EMAIL_REMETENTE: 'a@b.com' })).toThrow('SMTP_URL ausente')
  })

  it.each(['smtp.com:465', 'https://u:segredo@smtp.com', 'smtps://', 'u:segredo@smtp.com'])('"%s" não é URL de SMTP, e o erro não a repete', (invalida) => {
    expect(() => lerEmail({ SMTP_URL: invalida, EMAIL_REMETENTE: 'a@b.com' })).toThrow(/^(?!.*segredo)SMTP_URL inválida/)
  })

  it.each(['a', 'RPG Online', 'RPG <a@b.com', 'a@b.com>', 'a@b.com, c@d.com'])('"%s" não é remetente', (remetente) => {
    expect(() => lerEmail({ SMTP_URL: url, EMAIL_REMETENTE: remetente })).toThrow('EMAIL_REMETENTE inválido')
  })
})

it('lerSite: a primeira origem; fora de produção, sem CORS_ORIGIN, o site local', () => {
  expect(lerSite({ CORS_ORIGIN: 'https://a.com,https://b.com' })).toBe('https://a.com')
  expect(lerSite({})).toBe('http://localhost:5173')
})

it('sem DATABASE_URL, lança', () => {
  expect(() => exigirDatabaseUrl({})).toThrow('DATABASE_URL ausente')
  expect(() => exigirDatabaseUrl({ DATABASE_URL: 'postgresql://x' })).not.toThrow()
})
