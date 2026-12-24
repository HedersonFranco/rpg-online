import { useEffect, useRef, useState } from 'react'
import { Icone } from './Icone'
import { classeCampo, classeRotulo, condensado } from './estilosArquivo'

// Mesmo checklist de usuario.service.ts no backend (que é quem barra de verdade); aqui ele só aparece.
// Símbolo é qualquer coisa fora de letra, acento combinado ou número — espaço conta.
const REGRAS_SENHA = [
  { texto: '8 caracteres ou mais', atende: (s: string) => s.length >= 8 },
  { texto: 'Uma letra maiúscula', atende: (s: string) => /\p{Lu}/u.test(s) },
  { texto: 'Uma letra minúscula', atende: (s: string) => /\p{Ll}/u.test(s) },
  { texto: 'Um número', atende: (s: string) => /\p{N}/u.test(s) },
  { texto: 'Um símbolo (!@#...)', atende: (s: string) => /[^\p{L}\p{M}\p{N}]/u.test(s) },
]

// Senha nova com o checklist ao vivo (cadastro e troca de senha). Fora do checklist, o próprio campo impede o
// envio do formulário (setCustomValidity), então quem usa só trata do envio.
export function CampoSenhaNova({ rotulo, valor, onChange, disabled }: {
  rotulo: string
  valor: string
  onChange: (valor: string) => void
  disabled?: boolean
}) {
  const campo = useRef<HTMLInputElement>(null)
  const [mostrar, setMostrar] = useState(false)
  // Tentou enviar com a senha fora do checklist: o que falta passa a aparecer como erro.
  const [tentou, setTentou] = useState(false)
  const valida = REGRAS_SENHA.every((regra) => regra.atende(valor))

  useEffect(() => campo.current?.setCustomValidity(valida ? '' : 'Senha fora do checklist'), [valida])

  return (
    <div>
      <label htmlFor="senha-nova" className={classeRotulo}>{rotulo}</label>
      <div className="flex items-center gap-2">
        <input id="senha-nova" ref={campo} type={mostrar ? 'text' : 'password'} autoComplete="new-password" required
          maxLength={72} value={valor} onChange={(e) => onChange(e.target.value)} disabled={disabled} className={classeCampo}
          aria-describedby="regras-senha" aria-invalid={tentou && !valida}
          onInvalid={(e) => {
            // No lugar do balão do navegador: o checklist em vermelho, e o foco na senha para o leitor de tela
            // ler o que falta (aria-describedby).
            e.preventDefault()
            setTentou(true)
            e.currentTarget.focus()
          }} />
        <button type="button" onClick={() => setMostrar((v) => !v)} aria-label={mostrar ? 'Ocultar senha' : 'Mostrar senha'}
          className={`w-18 shrink-0 rounded-sm py-2 text-center text-xs font-bold tracking-[0.12em] text-tinta-700 uppercase hover:text-tinta-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tinta-900 ${condensado}`}>
          {mostrar ? 'Ocultar' : 'Mostrar'}
        </button>
      </div>
      <ul id="regras-senha" className="mt-2 space-y-1 text-xs">
        {REGRAS_SENHA.map(({ texto, atende }) => {
          const ok = atende(valor)
          return (
            <li key={texto} className={`flex items-center gap-1.5 ${ok ? 'text-tinta-900' : tentou ? 'font-bold text-carimbo-800' : 'text-tinta-600'}`}>
              <Icone nome={ok ? 'certo' : 'errado'} className="h-3.5 w-3.5 shrink-0" />
              {texto}
              <span className="sr-only">{ok ? ': ok' : ': falta'}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
