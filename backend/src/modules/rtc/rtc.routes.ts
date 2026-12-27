import { Router } from 'express'
import { lerTurn } from '../../lib/ambiente.js'
import { autenticar } from '../../middlewares/auth.js'
import { credencialTurn } from './credencialTurn.js'

// Lida ao carregar: configuração errada impede o servidor de subir, em vez de quebrar o vídeo de todos.
const turn = lerTurn(process.env)

// Quem responde ao STUN vê o IP de cada participante. O coturn também responde: com ele no ar, o Google sai.
const stun = turn ? turn.urls[0]!.replace(/^turns?:/, 'stun:').replace(/\?.*/, '') : 'stun:stun.l.google.com:19302'

// Servidores ICE pro WebRTC. STUN resolve a maioria das redes
// domésticas; entre redes restritivas (NAT simétrico, 4G, rede corporativa)
// só um TURN resolve — ele é configurado por ambiente (segredo fora do código).
export const rtcRoutes = Router()

rtcRoutes.get('/config', autenticar, (req, res) => {
  const iceServers: { urls: string | string[]; username?: string; credential?: string }[] = [
    { urls: stun },
  ]
  if (turn) iceServers.push({ urls: turn.urls, ...credencialTurn(turn.segredo, req.usuarioId!) })
  // A credencial é de uma pessoa e vence: nem o navegador nem um proxy pode guardá-la.
  res.set('Cache-Control', 'no-store')
  res.json({ iceServers, turnConfigurado: Boolean(turn) })
})
