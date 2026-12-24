import { Router } from 'express'
import { autenticar } from '../../middlewares/auth.js'
import { uploadAvatar } from '../../middlewares/upload.js'
import * as c from './fichaDnd.controller.js'

export const fichaDndRoutes = Router()

fichaDndRoutes.use(autenticar)

fichaDndRoutes.get('/:id', c.buscarController)
fichaDndRoutes.patch('/:id', c.atualizarController)
fichaDndRoutes.delete('/:id', c.removerController)
fichaDndRoutes.put('/:id/classes', c.trocarClassesController)
fichaDndRoutes.post('/:id/pericias', c.definirPericiaController)
fichaDndRoutes.post('/:id/vida', c.mudarVidaController)
fichaDndRoutes.post('/:id/espacos', c.definirEspacosController)
fichaDndRoutes.post('/:id/descanso', c.descansarController)
fichaDndRoutes.post('/:id/entradas', c.criarEntradaController)
fichaDndRoutes.patch('/:id/entradas/:entradaId', c.atualizarEntradaController)
fichaDndRoutes.delete('/:id/entradas/:entradaId', c.removerEntradaController)
// Antes do upload, quem pode: quem não pode editar a ficha nem chega a mandar o arquivo.
fichaDndRoutes.put('/:id/avatar', c.antesDoUploadDeAvatar, uploadAvatar, c.trocarAvatarController)
fichaDndRoutes.delete('/:id/avatar', c.removerAvatarController)
