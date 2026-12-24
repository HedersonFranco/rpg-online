// Para quem esqueceu a senha (não há recuperação por email na v1). Rode na pasta backend/ do servidor:
//   npx tsx scripts/redefinir-senha.ts pessoa@exemplo.com
// Troca a senha por uma aleatória e a mostra uma única vez. Sessões já abertas seguem valendo por até 24h.
import { randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { prisma } from '../src/lib/prisma.js'
import { faltasNaSenha, normalizarEmail, SALT_ROUNDS } from '../src/modules/usuario/usuario.service.js'

async function redefinir() {
  const email = normalizarEmail(process.argv[2])
  if (!email) throw new Error('Informe o email: npx tsx scripts/redefinir-senha.ts pessoa@exemplo.com')

  // 16 caracteres (96 bits). Sorteia de novo até ter maiúscula, minúscula, número e símbolo (- ou _).
  let senha
  do senha = randomBytes(12).toString('base64url')
  while (faltasNaSenha(senha).length > 0)

  const { count } = await prisma.usuario.updateMany({ where: { email }, data: { senha_hash: await bcrypt.hash(senha, SALT_ROUNDS) } })
  if (count === 0) throw new Error(`Nenhuma conta com o email ${email}. Nada mudou.`)
  console.log(`Senha nova de ${email}: ${senha}`)
  console.log('Ela não aparece de novo. Peça para a pessoa trocá-la em "Sua conta" depois de entrar.')
}

redefinir()
  .catch((erro: unknown) => {
    console.error(erro instanceof Error ? erro.message : erro)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
