// Para quem esqueceu a senha e não recebe o email (ou o site está sem SMTP_URL). Rode na pasta backend/ do servidor:
//   npx tsx scripts/redefinir-senha.ts pessoa@exemplo.com
// Troca a senha por uma aleatória, mostra-a uma única vez e encerra as sessões da pessoa. Uma mesa que já estava
// aberta cai em até 15 segundos (o servidor confere de tempos em tempos: RECONFERIR_SESSAO_MS em sockets/io.ts).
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

  const { count } = await prisma.usuario.updateMany({ where: { email }, data: { senha_hash: await bcrypt.hash(senha, SALT_ROUNDS), sessao: { increment: 1 } } })
  if (count === 0) throw new Error(`Nenhuma conta com o email ${email}. Nada mudou.`)
  console.log(`Senha nova de ${email}: ${senha}`)
  console.log('Quem estava com a conta aberta vai precisar entrar de novo.')
  console.log('Ela não aparece de novo. Peça para a pessoa trocá-la em "Sua conta" depois de entrar.')
}

redefinir()
  .catch((erro: unknown) => {
    console.error(erro instanceof Error ? erro.message : erro)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
