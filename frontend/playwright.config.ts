import { tmpdir } from 'node:os'
import path from 'node:path'
import { defineConfig } from '@playwright/test'

// Teste de tela: sobe o backend compilado e o build do frontend, em portas próprias, e usa a mesa pelo navegador.
// Precisa do mesmo banco dos testes de API (nome com "teste", migrations e seed aplicados). No PowerShell, em frontend/:
//   $env:DATABASE_URL = "postgresql://USUARIO:SENHA@127.0.0.1:5433/rpg_teste?schema=public"; npm run test:e2e
// Nada é apagado do banco no fim.
const endereco = process.env.DATABASE_URL ?? ''
const banco = URL.canParse(endereco) ? new URL(endereco).pathname.slice(1) : ''
if (!banco.includes('teste')) {
  throw new Error(`test:e2e só roda num banco com "teste" no nome; DATABASE_URL aponta para "${banco}". Nada foi tocado.`)
}

const API = 'http://127.0.0.1:3503'
const SITE = 'http://127.0.0.1:4503'
const ci = !!process.env.CI
// Fora de dist/: este build aponta para o servidor de teste e não pode ser publicado por engano.
const BUILD = 'node_modules/.tmp/e2e'

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: SITE,
    locale: 'pt-BR',
    viewport: { width: 1440, height: 900 },
    actionTimeout: 10_000,
    // Edge instalado na máquina de desenvolvimento; no CI, o Chromium que o Playwright baixa.
    channel: ci ? undefined : 'msedge',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'npm run build && npm start',
      cwd: '../backend',
      url: `${API}/health`,
      timeout: 120_000,
      env: {
        NODE_ENV: 'production',
        DATABASE_URL: endereco,
        JWT_SECRET: 'segredo-de-mentira-so-para-o-teste-de-tela',
        PORT: new URL(API).port,
        CORS_ORIGIN: SITE,
        TRUST_PROXY: '',
        UPLOADS_DIR: path.join(tmpdir(), 'rpg-teste-de-tela'),
      },
    },
    {
      command: `npx vite build --outDir ${BUILD} && npx vite preview --outDir ${BUILD} --host 127.0.0.1 --port ${new URL(SITE).port} --strictPort`,
      url: SITE,
      timeout: 120_000,
      env: { VITE_API_URL: API },
    },
  ],
})
