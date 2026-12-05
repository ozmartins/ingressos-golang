import { afterEach, describe, expect, it, vi } from 'vitest'
import { NaoAutenticado } from './http'
import { consultarPagamento, ErroPagamento, escolherForma, pagarReserva, ReservaExpirada, SessaoCancelada } from './pagamento'

afterEach(() => vi.unstubAllGlobals())

function resposta(status: number, corpo: unknown = {}) {
  return Promise.resolve(new Response(JSON.stringify(corpo), { status }))
}

const problema = (codigo: string, status: number) => ({ type: `https://cinema.example/errors/${codigo}`, title: 't', status })

const pagamento = (status: string) => ({
  transacao_id: 't1',
  reserva_id: 'r1',
  status,
  valor_total: 60,
  expira_em: '2026-11-15T21:10:00Z',
  criado_em: '2026-11-15T21:00:00Z',
})

describe('consultarPagamento', () => {
  it('envia o token pelo proxy e devolve a transação', async () => {
    const fetchFn = vi.fn((_u: string, _i?: RequestInit) => resposta(200, pagamento('PROCESSANDO')))
    vi.stubGlobal('fetch', fetchFn)
    expect((await consultarPagamento('r 1', 'tok'))?.status).toBe('PROCESSANDO')
    const [url, init] = fetchFn.mock.calls[0]
    expect(url).toBe('/pagamento/api/v1/pagamentos/reserva/r%201')
    expect((init?.headers as Record<string, string> | undefined)?.Authorization).toBe('Bearer tok')
  })

  it('404 é "ainda sem transação"; 401 e outros viram erros tipados', async () => {
    vi.stubGlobal('fetch', () => resposta(404))
    expect(await consultarPagamento('r', 't')).toBeNull()
    vi.stubGlobal('fetch', () => resposta(401))
    await expect(consultarPagamento('r', 't')).rejects.toBeInstanceOf(NaoAutenticado)
    vi.stubGlobal('fetch', () => resposta(503))
    await expect(consultarPagamento('r', 't')).rejects.toBeInstanceOf(ErroPagamento)
  })
})

describe('escolherForma', () => {
  it('posta só a forma de pagamento', async () => {
    const fetchFn = vi.fn((_u: string, _i?: RequestInit) => resposta(202, pagamento('PROCESSANDO')))
    vi.stubGlobal('fetch', fetchFn)
    expect(await escolherForma('r1', 'CARTAO_CREDITO', 'tok')).toBe('aceita')
    const [, init] = fetchFn.mock.calls[0]
    expect(init?.method).toBe('POST')
    expect(JSON.parse(init?.body as string)).toEqual({ forma_pagamento: 'CARTAO_CREDITO' })
  })

  it('distingue 404, forma já escolhida e reserva expirada', async () => {
    vi.stubGlobal('fetch', () => resposta(404))
    expect(await escolherForma('r', 'PIX', 't')).toBe('sem-transacao')
    vi.stubGlobal('fetch', () => resposta(409, problema('forma-pagamento-ja-escolhida', 409)))
    expect(await escolherForma('r', 'PIX', 't')).toBe('ja-escolhida')
    vi.stubGlobal('fetch', () => resposta(409, problema('reserva-expirada', 409)))
    await expect(escolherForma('r', 'PIX', 't')).rejects.toBeInstanceOf(ReservaExpirada)
    vi.stubGlobal('fetch', () => resposta(409, problema('sessao-cancelada', 409)))
    await expect(escolherForma('r', 'PIX', 't')).rejects.toBeInstanceOf(SessaoCancelada)
    vi.stubGlobal('fetch', () => resposta(401))
    await expect(escolherForma('r', 'PIX', 't')).rejects.toBeInstanceOf(NaoAutenticado)
  })
})

/** Responde em sequência; o último item se repete. */
function roteiro(passos: { post?: [number, unknown]; get?: [number, unknown] }[]) {
  let i = 0
  return vi.fn((_u: string, init?: RequestInit) => {
    const passo = passos[Math.min(i, passos.length - 1)]
    const atual = init?.method === 'POST' ? passo.post : passo.get
    if (!atual) throw new Error(`chamada inesperada no passo ${i}`)
    i++
    return resposta(atual[0], atual[1])
  })
}

describe('pagarReserva', () => {
  const rapido = { intervaloMs: 0 }

  it('repete a escolha até a transação existir e acompanha até o desfecho', async () => {
    const fetchFn = roteiro([
      { post: [404, problema('pagamento-nao-encontrado', 404)] },
      { post: [202, pagamento('PROCESSANDO')] },
      { get: [200, pagamento('PROCESSANDO')] },
      { get: [200, pagamento('PAGO')] },
    ])
    vi.stubGlobal('fetch', fetchFn)
    expect(await pagarReserva('r1', 'CARTAO_CREDITO', 't', rapido)).toBe('PAGO')
    expect(fetchFn.mock.calls.filter(([, i]) => i?.method === 'POST')).toHaveLength(2)
  })

  it('forma já escolhida (recarregou a página): só acompanha', async () => {
    vi.stubGlobal('fetch', roteiro([{ post: [409, problema('forma-pagamento-ja-escolhida', 409)] }, { get: [200, pagamento('RECUSADO')] }]))
    expect(await pagarReserva('r1', 'CARTAO_CREDITO', 't', rapido)).toBe('RECUSADO')
  })

  it('tolera 429/503 passageiros', async () => {
    vi.stubGlobal('fetch', roteiro([{ post: [503, {}] }, { post: [202, {}] }, { get: [429, {}] }, { get: [200, pagamento('PAGO')] }]))
    expect(await pagarReserva('r1', 'PIX', 't', rapido)).toBe('PAGO')
  })

  it('esgotadas as tentativas, devolve o último estado visto', async () => {
    vi.stubGlobal('fetch', roteiro([{ post: [202, {}] }, { get: [200, pagamento('PROCESSANDO')] }]))
    expect(await pagarReserva('r1', 'PIX', 't', { intervaloMs: 0, tentativasMax: 5 })).toBe('PROCESSANDO')
  })

  it('propaga reserva expirada e erros não passageiros', async () => {
    vi.stubGlobal('fetch', () => resposta(409, problema('reserva-expirada', 409)))
    await expect(pagarReserva('r1', 'PIX', 't', rapido)).rejects.toBeInstanceOf(ReservaExpirada)
    vi.stubGlobal('fetch', () => resposta(500))
    await expect(pagarReserva('r1', 'PIX', 't', rapido)).rejects.toBeInstanceOf(ErroPagamento)
  })

  it('para ao abortar', async () => {
    vi.stubGlobal('fetch', () => resposta(404))
    const c = new AbortController()
    const promessa = pagarReserva('r1', 'PIX', 't', { intervaloMs: 50, sinal: c.signal })
    c.abort()
    await expect(promessa).rejects.toMatchObject({ name: 'AbortError' })
  })
})

describe('pagarReserva — estorno', () => {
  it('ESTORNADO é final: para de acompanhar', async () => {
    const fetch = vi.fn((_u: string, init?: RequestInit) =>
      init?.method === 'POST' ? resposta(202, pagamento('PROCESSANDO')) : resposta(200, pagamento('ESTORNADO')),
    )
    vi.stubGlobal('fetch', fetch)
    expect(await pagarReserva('r1', 'PIX', 't', { intervaloMs: 1, tentativasMax: 5 })).toBe('ESTORNADO')
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})
