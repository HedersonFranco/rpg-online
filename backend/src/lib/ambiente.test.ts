import { describe, it, expect } from 'vitest'
import { exigirDatabaseUrl, lerCorsOrigin, lerTrustProxy } from './ambiente.js'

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

it('sem DATABASE_URL, lança', () => {
  expect(() => exigirDatabaseUrl({})).toThrow('DATABASE_URL ausente')
  expect(() => exigirDatabaseUrl({ DATABASE_URL: 'postgresql://x' })).not.toThrow()
})
