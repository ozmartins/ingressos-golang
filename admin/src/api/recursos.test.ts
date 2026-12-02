import { describe, expect, it } from 'vitest'
import { FORMULARIOS } from './formularios'
import { ORDEM_RECURSOS, RECURSOS, ehRecurso } from './recursos'
import { TABELA } from './tabela'

describe('RECURSOS', () => {
  it('cobre os quatro controllers CRUD da tabela de endpoints', () => {
    for (const r of ORDEM_RECURSOS) {
      const acoes = TABELA.filter((d) => d.controller === RECURSOS[r].controller).map((d) => d.acao)
      expect(acoes).toEqual(expect.arrayContaining(['listar', 'obter', 'criar', 'atualizar', 'remover']))
    }
  })

  it('formulários vêm de formularios.ts', () => {
    for (const r of ORDEM_RECURSOS) {
      expect(RECURSOS[r].formularioCriar).toBe(FORMULARIOS[`${r}.criar`])
      expect(RECURSOS[r].formularioEditar).toBe(FORMULARIOS[`${r}.atualizar`])
    }
  })

  it('filtros correspondem aos aceitos pela API', () => {
    for (const r of ORDEM_RECURSOS) {
      const listar = TABELA.find((d) => d.controller === r && d.acao === 'listar')!
      for (const f of RECURSOS[r].filtros) expect(listar.filtros).toContain(f.chave)
    }
  })

  it('filmes: colunas formatadas', () => {
    const o = { id: '1', titulo: 'Duna', duracao_minutos: 155, classificacao_etaria: '12', genero: 'Ficção', status: 'EM_CARTAZ' }
    expect(RECURSOS.filmes.colunas.map((c) => c.valor(o))).toEqual(['Duna', '155 min', '12', 'Ficção', 'Em cartaz'])
    expect(RECURSOS.filmes.descricaoRemocao(o)).toContain('Duna')
  })

  it('sessões: usa dados da grade e cai para ids sem eles', () => {
    const grade = { filme_titulo: 'Duna', cinema_nome: 'Cine UFSC', sala_numero: 3, tipo_tela: 'IMAX', preco_base: '42.50' }
    const cols = RECURSOS.sessoes.colunas
    expect(cols[0].valor(grade)).toBe('Duna')
    expect(cols[2].valor(grade)).toBe('3 (IMAX)')
    expect(cols[5].valor(grade)).toBe('R$ 42,50')
    expect(cols[0].valor({ filme_id: 'abc' })).toBe('abc')
  })

  it('campos uuid de sala e sessão têm recurso relacionado', () => {
    expect(RECURSOS.salas.relacionados.cinema_id.recurso).toBe('cinemas')
    expect(RECURSOS.sessoes.relacionados.filme_id.recurso).toBe('filmes')
    expect(RECURSOS.sessoes.relacionados.sala_id.recurso).toBe('salas')
  })

  it('ehRecurso valida nomes de rota', () => {
    expect(ehRecurso('filmes')).toBe(true)
    expect(ehRecurso('estado')).toBe(false)
    expect(ehRecurso(undefined)).toBe(false)
  })
})
