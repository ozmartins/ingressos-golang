import { describe, expect, it } from 'vitest'
import { dataHora, duracao, formatarFileiras, juntar, preco, rotulo, situacao } from './valores'

describe('valores', () => {
  it('rotula enums e preserva desconhecidos', () => {
    expect(rotulo('EM_CARTAZ')).toBe('Em cartaz')
    expect(rotulo('XYZ')).toBe('XYZ')
    expect(rotulo(3)).toBe('')
  })

  it('formata preço em reais', () => {
    expect(preco('42.50')).toBe('R$ 42,50')
    expect(preco('')).toBe('')
    expect(preco(10)).toBe('')
  })

  it('formata data e hora em pt-BR no fuso informado', () => {
    expect(dataHora('2026-12-01T15:30:00Z', 'UTC')).toBe('01/12/2026, 15:30')
    expect(dataHora('lixo')).toBe('lixo')
    expect(dataHora(undefined)).toBe('')
  })

  it('resume fileiras', () => {
    expect(
      formatarFileiras([
        { fileira: 'A', assentos: 10, tipo: 'NORMAL' },
        { fileira: 'B', assentos: 2, tipo: 'PCD' },
      ]),
    ).toBe('A (10), B (2 PCD)')
    expect(formatarFileiras(null)).toBe('')
  })

  it('situação, duração e junção', () => {
    expect(situacao({ ativo: false }, 'Ativo', 'Inativo')).toBe('Inativo')
    expect(situacao({}, 'Ativo', 'Inativo')).toBe('Ativo')
    expect(duracao({ duracao_minutos: 120 })).toBe('120 min')
    expect(juntar(['Florianópolis', undefined, 'SC'], '/')).toBe('Florianópolis/SC')
  })
})
