import { describe, expect, it, vi } from 'vitest'
import type { Cinema, Filme, Ingresso, Sala, SessaoCatalogo } from '../api/tipos'
import { dadosPdf, detalharIngressos, filtrarIngressos, ordenarIngressos, type ConsultasCatalogo, type IngressoDetalhado } from './meusIngressos'

const ingresso = (id: string, extra: Partial<Ingresso> = {}): Ingresso => ({
  ingresso_id: id,
  reserva_id: `r-${id}`,
  codigo_qr: `CIN1.${id}`,
  status: 'VALIDO',
  criado_em: '2026-11-01T10:00:00Z',
  sessao_id: 's1',
  poltronas: ['A1', 'A2'],
  ...extra,
})

const sessao: SessaoCatalogo = { id: 's1', filme_id: 'f1', sala_id: 'sa1', data_hora_inicio: '2026-12-20T20:00:00Z', idioma: 'DUBLADO', preco_base: '30.00', status: 'AGENDADA' }
const filme = { id: 'f1', titulo: 'Rocky', classificacao_etaria: '12', imagem_url: 'http://x/p.jpg' } as Filme
const sala = { id: 'sa1', cinema_id: 'c1', numero: 3 } as Sala
const cinema = { id: 'c1', nome: 'Cine Centro' } as Cinema

function consultas(over: Partial<ConsultasCatalogo> = {}) {
  return {
    sessao: vi.fn((id: string) => Promise.resolve(id === 's1' ? sessao : null)),
    filme: vi.fn(() => Promise.resolve(filme)),
    sala: vi.fn(() => Promise.resolve(sala)),
    cinema: vi.fn(() => Promise.resolve(cinema)),
    ...over,
  }
}

describe('detalharIngressos', () => {
  it('resolve filme, cinema, sala e horário de cada ingresso, consultando cada recurso uma vez', async () => {
    const c = consultas()
    const r = await detalharIngressos([ingresso('i1'), ingresso('i2')], c)
    expect(r[0].sessao).toEqual({ filmeTitulo: 'Rocky', classificacao: '12', posterUrl: 'http://x/p.jpg', cinemaNome: 'Cine Centro', sala: 3, inicio: sessao.data_hora_inicio })
    expect(r[0].poltronas).toEqual(['A1', 'A2'])
    expect(r[1].sessao).toEqual(r[0].sessao)
    for (const f of [c.sessao, c.filme, c.sala, c.cinema]) expect(f).toHaveBeenCalledTimes(1)
  })

  it('sem sessão no ingresso (emitido antes), não consulta o catálogo', async () => {
    const c = consultas()
    const [r] = await detalharIngressos([ingresso('i1', { sessao_id: null, poltronas: undefined })], c)
    expect(r.sessao).toBeNull()
    expect(r.poltronas).toEqual([])
    expect(c.sessao).not.toHaveBeenCalled()
  })

  it('sessão removida ou falha do catálogo: o ingresso segue, sem detalhes', async () => {
    const r = await detalharIngressos([ingresso('i1', { sessao_id: 'sumiu' })], consultas())
    expect(r[0].sessao).toBeNull()
    const falha = await detalharIngressos([ingresso('i1')], consultas({ cinema: () => Promise.reject(new Error('503')) }))
    expect(falha[0].sessao).toBeNull()
    expect(falha[0].ingresso.codigo_qr).toBe('CIN1.i1')
  })
})

describe('ordenarIngressos e filtrarIngressos', () => {
  const AGORA = new Date('2026-12-01T00:00:00Z').getTime()
  const item = (id: string, status: Ingresso['status'], inicio: string | null): IngressoDetalhado => ({
    ingresso: ingresso(id, { status }),
    sessao: inicio ? { filmeTitulo: id, posterUrl: null, cinemaNome: 'C', sala: 1, inicio } : null,
    poltronas: [],
  })

  it('válidos futuros primeiro (o mais próximo no topo), depois os demais do mais recente ao mais antigo', () => {
    const lista = [
      item('passado-velho', 'UTILIZADO', '2026-10-01T20:00:00Z'),
      item('futuro-longe', 'VALIDO', '2026-12-25T20:00:00Z'),
      item('passado-recente', 'VALIDO', '2026-11-20T20:00:00Z'),
      item('futuro-perto', 'VALIDO', '2026-12-05T20:00:00Z'),
      item('cancelado-futuro', 'CANCELADO', '2026-12-10T20:00:00Z'),
    ]
    expect(ordenarIngressos(lista, AGORA).map((i) => i.ingresso.ingresso_id)).toEqual([
      'futuro-perto',
      'futuro-longe',
      'cancelado-futuro',
      'passado-recente',
      'passado-velho',
    ])
  })

  it('filtra por situação', () => {
    const lista = [item('a', 'VALIDO', null), item('b', 'UTILIZADO', null)]
    expect(filtrarIngressos(lista, 'TODOS')).toHaveLength(2)
    expect(filtrarIngressos(lista, 'UTILIZADO').map((i) => i.ingresso.ingresso_id)).toEqual(['b'])
  })
})

describe('dadosPdf', () => {
  const detalhe = { filmeTitulo: 'Rocky', classificacao: '12', posterUrl: null, cinemaNome: 'Cine Centro', sala: 3, inicio: '2026-12-20T20:00:00Z' }
  const item = (extra: Partial<Ingresso> = {}, sessao: IngressoDetalhado['sessao'] = detalhe, poltronas = ['A1', 'A2']): IngressoDetalhado => ({
    ingresso: ingresso('i1', { valor_total: 60.26, ...extra }),
    sessao,
    poltronas,
  })

  it('usa o valor pago (não o preço atual) e a reserva como pedido', () => {
    expect(dadosPdf(item())).toEqual({
      reservaId: 'r-i1',
      filmeTitulo: 'Rocky',
      classificacao: '12',
      cinemaNome: 'Cine Centro',
      sala: 3,
      inicio: '2026-12-20T20:00:00Z',
      rotulos: ['A1', 'A2'],
      precoCentavos: 3013,
      taxaCentavos: 0,
      totalCentavos: 6026,
    })
  })

  it.each([
    ['sem valor pago', item({ valor_total: null })],
    ['sem sessão resolvida', item({}, null)],
    ['sem poltronas', item({}, detalhe, [])],
    ['utilizado', item({ status: 'UTILIZADO' })],
  ])('%s: sem PDF', (_nome, i) => {
    expect(dadosPdf(i)).toBeNull()
  })
})
