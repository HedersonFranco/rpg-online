import { expect, it } from 'vitest'
import { credencialTurn } from './credencialTurn.js'

it('vale 24 h e a senha é a mesma que o coturn calcula', () => {
  const agora = Date.UTC(2025, 11, 31) + 999
  // Senha calculada fora do Node:
  // printf %s "$usuario" | openssl dgst -sha1 -hmac "$segredo" -binary | openssl base64
  expect(credencialTurn('segredo-de-mentira-so-para-teste-0123456789', '11111111-2222-3333-4444-555555555555', agora)).toEqual({
    username: '1767225600:11111111-2222-3333-4444-555555555555',
    credential: 'rBRntHyiMZHtpMmNc7nEFD6Z87I=',
  })
})
