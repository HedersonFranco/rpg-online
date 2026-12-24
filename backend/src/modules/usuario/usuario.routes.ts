import { Router } from 'express'
import { apagarContaController, cadastrarController, loginController, meController, trocarSenhaController } from './usuario.controller.js'
import { autenticar } from '../../middlewares/auth.js'
import { authRateLimiter } from '../../middlewares/rateLimit.js'

export const usuarioRoutes = Router()

usuarioRoutes.post('/cadastro', authRateLimiter, cadastrarController)
usuarioRoutes.post('/login', authRateLimiter, loginController)
usuarioRoutes.get('/me', autenticar, meController)
// Com o limite de tentativas: as duas conferem a senha, e um token roubado não pode servir para adivinhá-la.
usuarioRoutes.patch('/me/senha', autenticar, authRateLimiter, trocarSenhaController)
usuarioRoutes.delete('/me', autenticar, authRateLimiter, apagarContaController)
