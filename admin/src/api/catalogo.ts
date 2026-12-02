import { FalhaRequisicao, requisitar, type Base } from './cliente'
import { erroDeFalha, erroDeResposta, type ErroApi } from './mensagens'
import { buscarDefinicao, type Acao, type Controller } from './tabela'
import { ehObjeto, type Registro } from './valores'

/** Dependências de uma chamada ao catálogo (injetadas para facilitar testes). */
export interface Contexto {
  fetchFn: typeof fetch
  base: Base
  token: string | null
}

export type Resultado<T> = { ok: true; dados: T } | { ok: false; erro: ErroApi }

export interface InfoPagina {
  pagina: number
  tamanho: number
  total: number
  temProxima: boolean
}

export interface Pagina {
  itens: Registro[]
  pagina: InfoPagina
}

async function executar(
  ctx: Contexto,
  controller: Controller,
  acao: Acao,
  opcoes: { id?: string; query?: Record<string, string>; corpo?: unknown } = {},
): Promise<Resultado<unknown>> {
  const def = buscarDefinicao(controller, acao)
  if (def === undefined) throw new Error(`definição inexistente: ${controller} ${acao}`)
  try {
    const resposta = await requisitar(ctx.fetchFn, ctx.base, {
      metodo: def.metodo,
      caminho: def.caminho.replace('{id}', encodeURIComponent(opcoes.id ?? '')),
      raiz: def.raiz,
      query: opcoes.query ?? {},
      corpo: opcoes.corpo,
      token: def.protegido ? ctx.token : null,
    })
    if (resposta.status >= 200 && resposta.status < 300) return { ok: true, dados: resposta.corpo }
    return { ok: false, erro: erroDeResposta(resposta) }
  } catch (e) {
    if (e instanceof FalhaRequisicao) return { ok: false, erro: erroDeFalha(e) }
    throw e
  }
}

function comoRegistro(r: Resultado<unknown>): Resultado<Registro> {
  if (!r.ok) return r
  return ehObjeto(r.dados) ? { ok: true, dados: r.dados } : { ok: true, dados: {} }
}

function numero(o: Registro, chave: string, padrao: number): number {
  const v = o[chave]
  return typeof v === 'number' ? v : padrao
}

export async function listar(
  ctx: Contexto,
  controller: Controller,
  consulta: Record<string, string> = {},
): Promise<Resultado<Pagina>> {
  const r = await executar(ctx, controller, 'listar', { query: consulta })
  if (!r.ok) return r
  const corpo = ehObjeto(r.dados) ? r.dados : {}
  const itens = Array.isArray(corpo.itens) ? corpo.itens.filter(ehObjeto) : []
  const p = ehObjeto(corpo.pagina) ? corpo.pagina : {}
  return {
    ok: true,
    dados: {
      itens,
      pagina: {
        pagina: numero(p, 'pagina', 1),
        tamanho: numero(p, 'tamanho', itens.length),
        total: numero(p, 'total', itens.length),
        temProxima: p.tem_proxima === true,
      },
    },
  }
}

export async function obter(ctx: Contexto, controller: Controller, id: string) {
  return comoRegistro(await executar(ctx, controller, 'obter', { id }))
}

export async function criar(ctx: Contexto, controller: Controller, corpo: Registro) {
  return comoRegistro(await executar(ctx, controller, 'criar', { corpo }))
}

export async function atualizar(ctx: Contexto, controller: Controller, id: string, corpo: Registro) {
  return comoRegistro(await executar(ctx, controller, 'atualizar', { id, corpo }))
}

export async function remover(ctx: Contexto, controller: Controller, id: string): Promise<Resultado<null>> {
  const r = await executar(ctx, controller, 'remover', { id })
  return r.ok ? { ok: true, dados: null } : r
}

/** Estado do serviço (`GET /health`). */
export async function estado(ctx: Contexto) {
  return comoRegistro(await executar(ctx, 'operacional', 'health'))
}
