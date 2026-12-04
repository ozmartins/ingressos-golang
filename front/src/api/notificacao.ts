import { esperar, NaoAutenticado } from './http'
import type { Ingresso } from './tipos'

function base(): string {
  return (import.meta.env.VITE_NOTIFICACAO_URL ?? '/notificacao').replace(/\/$/, '')
}

export class ErroNotificacao extends Error {
  readonly status: number
  constructor(status: number) {
    super(`Falha ao consultar os ingressos (HTTP ${status}).`)
    this.status = status
    this.name = 'ErroNotificacao'
  }
}

function ehIngresso(valor: unknown): valor is Ingresso {
  if (typeof valor !== 'object' || valor === null) return false
  const i = valor as Partial<Ingresso>
  return typeof i.ingresso_id === 'string' && typeof i.reserva_id === 'string' && typeof i.codigo_qr === 'string' && typeof i.status === 'string'
}

/** Ingressos da pessoa logada (lista vazia não é erro). */
export async function listarMeusIngressos(token: string, sinal?: AbortSignal): Promise<Ingresso[]> {
  const resposta = await fetch(`${base()}/api/v1/ingressos/meus-ingressos`, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    signal: sinal,
  })
  if (resposta.status === 401) throw new NaoAutenticado()
  if (!resposta.ok) throw new ErroNotificacao(resposta.status)
  const corpo: unknown = await resposta.json()
  if (!Array.isArray(corpo) || !corpo.every(ehIngresso)) throw new Error('Resposta inesperada do serviço de notificação.')
  return corpo
}

export interface OpcoesEspera {
  intervaloMs?: number
  tentativasMax?: number
  sinal?: AbortSignal
}

/**
 * Espera a emissão do ingresso da reserva: ela acontece de forma assíncrona,
 * no consumo de `pagamento.sucesso`. Devolve `null` se não aparecer a tempo.
 */
export async function aguardarIngresso(
  reservaId: string,
  token: string,
  { intervaloMs = 1000, tentativasMax = 30, sinal }: OpcoesEspera = {},
): Promise<Ingresso | null> {
  for (let tentativa = 0; tentativa < tentativasMax; tentativa++) {
    if (tentativa > 0) await esperar(intervaloMs, sinal)
    try {
      const ingresso = (await listarMeusIngressos(token, sinal)).find((i) => i.reserva_id === reservaId)
      if (ingresso) return ingresso
    } catch (erro) {
      if (!(erro instanceof ErroNotificacao && erro.status >= 500)) throw erro
    }
  }
  return null
}
