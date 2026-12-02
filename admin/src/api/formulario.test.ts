import { describe, expect, it } from 'vitest'
import { mapearErrosApi, isoParaLocal, validarTudo, valoresIniciais, type ValoresForm } from './formulario'
import { FORMULARIOS } from './formularios'

const FILME = FORMULARIOS['filmes.criar']
const SALA_CRIAR = FORMULARIOS['salas.criar']
const SALA_EDITAR = FORMULARIOS['salas.atualizar']
const SESSAO_EDITAR = FORMULARIOS['sessoes.atualizar']

describe('valoresIniciais', () => {
  it('criação usa os valores padrão e deixa o resto vazio', () => {
    const v = valoresIniciais(FILME)
    expect(v.campos.status).toBe('EM_CARTAZ')
    expect(v.campos.titulo).toBe('')
  })

  it('edição converte o registro: lógico, número e data/hora local', () => {
    const v = valoresIniciais(FORMULARIOS['sessoes.atualizar'], {
      filme_id: 'f1',
      data_hora_inicio: '2026-12-01T15:30:00Z',
      idioma: 'DUBLADO',
      preco_base: '42.50',
      status: 'AGENDADA',
    })
    expect(v.campos.filme_id).toBe('f1')
    expect(v.campos.preco_base).toBe('42.50')
    expect(v.campos.data_hora_inicio).toMatch(/^2026-12-0[12]T\d{2}:\d{2}$/)
    const s = valoresIniciais(SALA_EDITAR, { numero: 3, tipo_tela: 'IMAX', ativo: false })
    expect(s.campos).toMatchObject({ numero: '3', tipo_tela: 'IMAX', ativo: 'false' })
  })

  it('formulário de edição de sala não tem cinema nem fileiras; o de sessão não tem sala', () => {
    expect(SALA_EDITAR.map((c) => c.chave)).toEqual(['numero', 'tipo_tela', 'ativo'])
    expect(SESSAO_EDITAR.map((c) => c.chave)).not.toContain('sala_id')
  })
})

describe('validarTudo', () => {
  it('reporta todos os campos obrigatórios vazios de uma vez e não monta corpo', () => {
    const r = validarTudo(FILME, valoresIniciais(FILME))
    expect(Object.keys(r.erros).sort()).toEqual(['classificacao_etaria', 'duracao_minutos', 'genero', 'titulo'])
    expect(r.corpo).toBeUndefined()
  })

  it('monta o corpo com tipos convertidos e omite opcionais vazios', () => {
    const v = valoresIniciais(FILME)
    Object.assign(v.campos, { titulo: ' Duna ', duracao_minutos: '155', classificacao_etaria: '12', genero: 'Ficção' })
    const r = validarTudo(FILME, v)
    expect(r.erros).toEqual({})
    expect(r.corpo).toEqual({
      titulo: 'Duna',
      duracao_minutos: 155,
      classificacao_etaria: '12',
      genero: 'Ficção',
      status: 'EM_CARTAZ',
    })
  })

  it('data/hora local vira ISO', () => {
    const v: ValoresForm = valoresIniciais(SESSAO_EDITAR)
    Object.assign(v.campos, {
      filme_id: '0b7f4d32-5a3a-4d0e-9d1f-3f4b3c1d2e10',
      data_hora_inicio: '2026-12-01T15:30',
      idioma: 'LEGENDADO',
      preco_base: '42,5',
    })
    const r = validarTudo(SESSAO_EDITAR, v)
    expect(r.erros).toEqual({})
    expect(r.corpo?.data_hora_inicio).toBe(new Date(2026, 11, 1, 15, 30).toISOString())
    expect(r.corpo?.preco_base).toBe('42.5')
  })

  it('sala: exige ao menos uma fileira e valida cada linha', () => {
    const v = valoresIniciais(SALA_CRIAR)
    Object.assign(v.campos, { cinema_id: '0b7f4d32-5a3a-4d0e-9d1f-3f4b3c1d2e10', numero: '1', tipo_tela: '2D' })
    expect(validarTudo(SALA_CRIAR, v).erros.fileiras).toMatch(/ao menos uma fileira/)

    v.fileiras = [{ fileira: 'a1', assentos: '0', tipo: 'NORMAL' }]
    expect(validarTudo(SALA_CRIAR, v).erros.fileiras).toMatch(/fileira 1 \(letra\).*fileira 1 \(assentos\)/)

    v.fileiras = [
      { fileira: 'a', assentos: '10', tipo: 'NORMAL' },
      { fileira: 'b', assentos: '2', tipo: 'PCD' },
      { fileira: '', assentos: '', tipo: 'NORMAL' },
    ]
    const r = validarTudo(SALA_CRIAR, v)
    expect(r.erros).toEqual({})
    expect(r.corpo?.fileiras).toEqual([
      { fileira: 'A', assentos: 10, tipo: 'NORMAL' },
      { fileira: 'B', assentos: 2, tipo: 'PCD' },
    ])
  })
})

describe('mapearErrosApi', () => {
  it('põe erros junto dos campos conhecidos e o resto no geral', () => {
    const r = mapearErrosApi(
      {
        status: 400,
        titulo: 'Entrada inválida',
        porCampo: { titulo: 'já existe', 'fileiras[0].assentos': 'inválido', desconhecido: 'x' },
        geral: ['falha geral'],
      },
      FORMULARIOS['salas.criar'].concat(FILME),
    )
    expect(r.porCampo).toEqual({ titulo: 'já existe', fileiras: 'inválido' })
    expect(r.geral).toEqual(['falha geral', 'desconhecido: x'])
  })
})

describe('isoParaLocal', () => {
  it('ISO inválido vira vazio', () => {
    expect(isoParaLocal('xx')).toBe('')
  })
})
