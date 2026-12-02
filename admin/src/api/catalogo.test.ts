import { describe, expect, it } from 'vitest'
import { atualizar, criar, estado, listar, obter, remover, type Contexto } from './catalogo'
import { BASE_TESTE, fakeFetch, fetchQueFalha, respostaJson } from './fakes'

const ctxCom = (fetchFn: typeof fetch, token: string | null = 't'): Contexto => ({
  fetchFn,
  base: BASE_TESTE,
  token,
})

describe('listar', () => {
  it('normaliza itens e paginação e envia filtros', async () => {
    const { fn, chamadas } = fakeFetch(() =>
      respostaJson(200, {
        itens: [{ id: '1' }],
        pagina: { pagina: 2, tamanho: 20, total: 41, tem_proxima: true },
      }),
    )
    const r = await listar(ctxCom(fn, null), 'filmes', { status: 'BREVE', page: '2' })
    expect(chamadas[0].url).toBe('/catalogo/api/v1/filmes?status=BREVE&page=2')
    expect(r).toEqual({
      ok: true,
      dados: { itens: [{ id: '1' }], pagina: { pagina: 2, tamanho: 20, total: 41, temProxima: true } },
    })
  })

  it('leitura pública não envia token', async () => {
    const { fn, chamadas } = fakeFetch(() => respostaJson(200, { itens: [] }))
    await listar(ctxCom(fn, 'segredo'), 'cinemas')
    expect(chamadas[0].init.headers).not.toHaveProperty('Authorization')
  })

  it('erro da API vira ErroApi', async () => {
    const { fn } = fakeFetch(() => respostaJson(503, { title: 'Indisponível' }))
    const r = await listar(ctxCom(fn), 'filmes')
    expect(r).toMatchObject({ ok: false, erro: { status: 503, titulo: 'Indisponível' } })
  })

  it('falha de rede vira ErroApi com status 0', async () => {
    const r = await listar(ctxCom(fetchQueFalha()), 'filmes')
    expect(r).toMatchObject({ ok: false, erro: { status: 0 } })
  })
})

describe('escrita', () => {
  it('criar envia POST com token e corpo', async () => {
    const { fn, chamadas } = fakeFetch(() => respostaJson(201, { id: '9' }))
    const r = await criar(ctxCom(fn), 'filmes', { titulo: 'X' })
    expect(r).toEqual({ ok: true, dados: { id: '9' } })
    expect(chamadas[0].init.method).toBe('POST')
    expect(chamadas[0].init.headers).toHaveProperty('Authorization', 'Bearer t')
    expect(chamadas[0].init.body).toBe('{"titulo":"X"}')
  })

  it('atualizar usa PUT no id (escapado)', async () => {
    const { fn, chamadas } = fakeFetch(() => respostaJson(200, { id: 'a/b' }))
    await atualizar(ctxCom(fn), 'salas', 'a/b', { numero: 2 })
    expect(chamadas[0].url).toBe('/catalogo/api/v1/salas/a%2Fb')
    expect(chamadas[0].init.method).toBe('PUT')
  })

  it('remover aceita 204 e mantém o erro 409', async () => {
    const ok = fakeFetch(() => new Response(null, { status: 204 }))
    expect(await remover(ctxCom(ok.fn), 'cinemas', '1')).toEqual({ ok: true, dados: null })
    const conflito = fakeFetch(() => respostaJson(409, { title: 'Cinema com salas' }))
    expect(await remover(ctxCom(conflito.fn), 'cinemas', '1')).toMatchObject({
      ok: false,
      erro: { status: 409, titulo: 'Cinema com salas' },
    })
  })

  it('401 e 403 aparecem com o status para a tela decidir', async () => {
    const a = fakeFetch(() => respostaJson(401, null))
    expect(await criar(ctxCom(a.fn), 'filmes', {})).toMatchObject({ ok: false, erro: { status: 401 } })
    const b = fakeFetch(() => respostaJson(403, null))
    expect(await remover(ctxCom(b.fn), 'filmes', '1')).toMatchObject({ ok: false, erro: { status: 403 } })
  })
})

describe('obter e estado', () => {
  it('obter devolve o registro', async () => {
    const { fn, chamadas } = fakeFetch(() => respostaJson(200, { id: '1', titulo: 'X' }))
    expect(await obter(ctxCom(fn), 'filmes', '1')).toEqual({ ok: true, dados: { id: '1', titulo: 'X' } })
    expect(chamadas[0].url).toBe('/catalogo/api/v1/filmes/1')
  })

  it('estado consulta /health na raiz', async () => {
    const { fn, chamadas } = fakeFetch(() => respostaJson(200, { status: 'ok' }))
    expect(await estado(ctxCom(fn))).toEqual({ ok: true, dados: { status: 'ok' } })
    expect(chamadas[0].url).toBe('/catalogo/health')
  })
})
