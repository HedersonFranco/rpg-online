import nodemailer from 'nodemailer'
import { lerEmail, lerSite } from './ambiente.js'

// Lidas ao carregar: configuração errada impede o servidor de subir, em vez de falhar no primeiro email.
const config = lerEmail(process.env)
export const SITE = lerSite(process.env)

const transporte = config && nodemailer.createTransport({
  url: config.url,
  // Com smtp://, exige a cifra (STARTTLS): sem isto, quem estivesse no meio do caminho poderia desligá-la e ler o link.
  requireTLS: !['localhost', '127.0.0.1'].includes(new URL(config.url).hostname),
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 10_000,
})

// Em produção, sem SMTP não há como avisar ninguém. Fora dela, o email aparece no console.
export const emailLigado = Boolean(transporte) || process.env.NODE_ENV !== 'production'

export async function enviarEmail(para: string, assunto: string, texto: string) {
  if (!transporte) {
    console.log(`[email não enviado: sem SMTP_URL] Para: ${para}\n${assunto}\n\n${texto}`)
    return
  }
  // Em objeto, o endereço não é interpretado: "a,b@x.com" não vira dois destinatários.
  await transporte.sendMail({ from: config!.remetente, to: { name: '', address: para }, subject: assunto, text: texto })
}
