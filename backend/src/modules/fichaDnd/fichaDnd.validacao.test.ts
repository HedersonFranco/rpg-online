import { describe, expect, it } from 'vitest'
import { lerClasses, lerCriacao, lerEdicao, lerEntrada, lerProficiencias } from './fichaDnd.validacao.js'

const recusa = (fn: () => unknown) => expect(fn).toThrow(expect.objectContaining({ statusCode: 400 }))

describe('fichaDnd — leitura do pedido', () => {
  it('edição: só os campos enviados; ignora avatarUrl; recusa PV, tipo errado, chave desconhecida e repetida', () => {
    expect(lerEdicao({ con: 14, avatarUrl: 'http://x', inventario: null })).toEqual({ con: 14, inventario: null })
    const ruins = [
      { pv_atual: 5 }, { pv_temp: 0 }, { con: '14' }, { con: 31 }, { con: null }, { escudo: 1 }, { exaustao: 7 }, { nome: 3 },
      { deslocamento: NaN }, { deslocamento: -1 }, { condicoes: 'CEGO' }, { condicoes: ['CEGO', 'CEGO'] }, { condicoes: ['X'] },
      { salvaguardasExtras: [{}] }, { inventario: 'x'.repeat(10_001) }, { inventario: 'a\0b' }, { tipoArmadura: 'toString' },
    ]
    for (const dados of ruins) recusa(() => lerEdicao(dados))
  })

  it('criação: campo ausente é erro; classes e proficiências conferidas', () => {
    recusa(() => lerCriacao({ nome: 'Ayla' }))
    expect(lerClasses([{ classe: 'MAGO', nivel: 2, subclasse: ' Evocação ' }, { classe: 'LADINO', nivel: 1 }])).toEqual([
      { classe: 'MAGO', nivel: 2, subclasse: 'Evocação', ordem: 0 },
      { classe: 'LADINO', nivel: 1, subclasse: '', ordem: 1 },
    ])
    for (const c of [undefined, [], [null], [{ classe: 'MAGO', nivel: 21 }], [{ classe: 'MAGO', nivel: 1, subclasse: 5 }]]) recusa(() => lerClasses(c))
    recusa(() => lerProficiencias(['furtividade', 'furtividade']))
  })

  it('entrada: campo de outro tipo é recusado e os padrões da arma entram', () => {
    expect(lerEntrada('ITEM', { nome: 'Adaga', tipoArma: 'CORPO_A_CORPO', dano: '1d4', acuidade: true })).toMatchObject({
      quantidade: 1, dano: '1d4', acuidade: true, proficiente: false, bonusMagico: 0, margemCritico: 20, circulo: null, preparada: false,
    })
    // O que está gravado de outro tipo (nulo ou false) não conta como enviado.
    expect(lerEntrada('TALENTO', { nome: 'Alerta', preparada: false, circulo: null })).toMatchObject({ tipo: 'TALENTO', descricao: '' })
    const ruins: [unknown, Record<string, unknown>][] = [
      ['TALENTO', { nome: 'x', preparada: true }], ['ITEM', { nome: 'x', circulo: 0 }], ['ITEM', { nome: 'x', dano: '1d6' }],
      ['ITEM', { nome: 'x', tipoArma: 'DISTANCIA' }], ['ITEM', { nome: 'x', tipoArma: 'DISTANCIA', dano: 6 }],
      ['MAGIA', { nome: 'x', circulo: 10, escola: 'ILUSAO' }], ['MAGIA', { nome: 'x', circulo: 1 }], ['constructor', { nome: 'x' }], [undefined, {}],
    ]
    for (const [tipo, dados] of ruins) recusa(() => lerEntrada(tipo, dados))
  })
})
