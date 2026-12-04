import { afterEach, describe, expect, it, vi } from 'vitest'
import { NaoAutenticado } from './http'
import { aguardarIngresso, ErroNotificacao, listarMeusIngressos } from './notificacao'

afterEach(() => vi.unstubAllGlobals())

function resposta(status: number, corpo: unknown = {}) {
  return Promise.resolve(new Response(JSON.stringify(corpo), { status }))
}

const ingresso = (reserva: string) => ({ ingresso_id: `i-${reserva}`, reserva_id: reserva, codigo_qr: `CIN1.${reserva}`, status: 'VALIDO', criado_em: '2026-11-15T21:00:00Z' })

describe('listarMeusIngressos', () => {
  it('envia o token pelo proxy e devolve a lista', async () => {
    const fetchFn = vi.fn((_u: string, _i?: RequestInit) => resposta(200, [ingresso('r1')]))
    vi.stubGlobal('fetch', fetchFn)
    expect(await listarMeusIngressos('tok')).toEqual([ingresso('r1')])
    const [url, init] = fetchFn.mock.calls[0]
    expect(url).toBe('/notificacao/api/v1/ingressos/meus-ingressos')
    expect((init?.headers as Record<string, string> | undefined)?.Authorization).toBe('Bearer tok')
  })

  it('401 vira não autenticado; corpo inesperado é rejeitado', async () => {
    vi.stubGlobal('fetch', () => resposta(401))
    await expect(listarMeusIngressos('t')).rejects.toBeInstanceOf(NaoAutenticado)
    vi.stubGlobal('fetch', () => resposta(200, [{}]))
    await expect(listarMeusIngressos('t')).rejects.toThrow('inesperada')
  })
})

describe('aguardarIngresso', () => {
  it('consulta até aparecer o ingresso da reserva', async () => {
    const respostas = [[], [ingresso('outra')], [ingresso('outra'), ingresso('r1')]]
    let i = 0
    vi.stubGlobal('fetch', () => resposta(200, respostas[Math.min(i++, 2)]))
    expect((await aguardarIngresso('r1', 't', { intervaloMs: 0 }))?.codigo_qr).toBe('CIN1.r1')
    expect(i).toBe(3)
  })

  it('tolera 5xx e devolve null quando não aparece a tempo', async () => {
    let i = 0
    vi.stubGlobal('fetch', () => (i++ === 0 ? resposta(503) : resposta(200, [])))
    expect(await aguardarIngresso('r1', 't', { intervaloMs: 0, tentativasMax: 3 })).toBeNull()
    expect(i).toBe(3)
  })

  it('propaga 4xx', async () => {
    vi.stubGlobal('fetch', () => resposta(403))
    await expect(aguardarIngresso('r1', 't', { intervaloMs: 0 })).rejects.toBeInstanceOf(ErroNotificacao)
  })
})
