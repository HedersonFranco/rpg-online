import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Sem o endereço da API, o site publicado procuraria o servidor em http://localhost:3333 no computador de
// quem visita, e nada no build avisaria. No `npm run dev`, esse padrão continua valendo.
function exigirEnderecoDaApi(valor: string | undefined) {
  if (valor && URL.canParse(valor) && new URL(valor).origin === valor) return
  throw new Error(
    `VITE_API_URL ${valor ? `inválida ("${valor}")` : 'ausente'}: o build precisa do endereço da API, só com protocolo, domínio e porta, ` +
      'sem barra no fim (ex.: https://api.seudominio.com). No seu computador, copie .env.example para .env.local.',
  )
}

export default defineConfig(({ command, mode }) => {
  if (command === 'build') exigirEnderecoDaApi(loadEnv(mode, import.meta.dirname).VITE_API_URL)
  return { plugins: [react(), tailwindcss()] }
})
