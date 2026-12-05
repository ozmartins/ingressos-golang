import { esperar, NaoAutenticado } from './http'
import type { FormaPagamento, Pagamento, Problem, StatusPagamento } from './tipos'

function base(): string {
  return (import.meta.env.VITE_PAGAMENTO_URL ?? '/pagamento').replace(/\/$/, '')
}

/** O prazo da reserva venceu antes da escolha da forma; os assentos foram liberados. */
export class ReservaExpirada extends Error {
  constructor() {
    super('O prazo da reserva terminou.')
    this.name = 'ReservaExpirada'
  }
}

/** A sessão da reserva foi cancelada: não há mais o que pagar. */
export class SessaoCancelada extends Error {
  constructor() {
    super('A sessão foi cancelada.')
    this.name = 'SessaoCancelada'
  }
}

export class ErroPagamento extends Error {
  readonly status: number
  constructor(status: number) {
    super(`Falha ao falar com o serviço de pagamento (HTTP ${status}).`)
    this.status = status
    this.name = 'ErroPagamento'
  }
}

const url = (reservaId: string) => `${base()}/api/v1/pagamentos/reserva/${encodeURIComponent(reservaId)}`

async function codigoDoProblema(resposta: Response): Promise<string> {
  try {
    const p = (await resposta.json()) as Partial<Problem>
    return typeof p.type === 'string' ? (p.type.split('/').pop() ?? '') : ''
  } catch {
    return ''
  }
}

function ehPagamento(valor: unknown): valor is Pagamento {
  if (typeof valor !== 'object' || valor === null) return false
  const p = valor as Partial<Pagamento>
  return typeof p.reserva_id === 'string' && typeof p.status === 'string'
}

/** Estado do pagamento da reserva; `null` enquanto o serviço ainda não abriu a transação (404). */
export async function consultarPagamento(reservaId: string, token: string, sinal?: AbortSignal): Promise<Pagamento | null> {
  const resposta = await fetch(url(reservaId), {
    headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    signal: sinal,
  })
  if (resposta.status === 404) return null
  if (resposta.status === 401) throw new NaoAutenticado()
  if (!resposta.ok) throw new ErroPagamento(resposta.status)
  const corpo: unknown = await resposta.json()
  if (!ehPagamento(corpo)) throw new Error('Resposta inesperada do serviço de pagamento.')
  return corpo
}

export type ResultadoEscolha = 'aceita' | 'ja-escolhida' | 'sem-transacao'

/**
 * Escolhe a forma de pagamento; a cobrança acontece depois, fora da requisição.
 * Nenhum dado de cartão é enviado: o serviço só recebe a forma.
 */
export async function escolherForma(reservaId: string, forma: FormaPagamento, token: string, sinal?: AbortSignal): Promise<ResultadoEscolha> {
  const resposta = await fetch(url(reservaId), {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ forma_pagamento: forma }),
    signal: sinal,
  })
  if (resposta.ok) return 'aceita'
  switch (resposta.status) {
    case 401:
      throw new NaoAutenticado()
    case 404:
      return 'sem-transacao'
    case 409: {
      const codigo = await codigoDoProblema(resposta)
      if (codigo === 'reserva-expirada') throw new ReservaExpirada()
      if (codigo === 'sessao-cancelada') throw new SessaoCancelada()
      return 'ja-escolhida'
    }
    default:
      throw new ErroPagamento(resposta.status)
  }
}

/** Estados em que a transação não muda mais sem intervenção (ou nunca mais). */
const FINAIS: ReadonlySet<StatusPagamento> = new Set(['PAGO', 'RECUSADO', 'CANCELADO', 'PENDENTE_VERIFICACAO', 'ESTORNADO'])

/** Falhas passageiras: vale tentar de novo na próxima volta. */
const passageira = (erro: unknown) => erro instanceof ErroPagamento && (erro.status === 429 || erro.status === 503)

export interface OpcoesAcompanhamento {
  intervaloMs?: number
  /** Voltas (escolha + consultas) antes de desistir de esperar. */
  tentativasMax?: number
  sinal?: AbortSignal
}

/**
 * Escolhe a forma e acompanha a transação até um estado final. A transação nasce
 * do evento `reserva.criada`, então logo após reservar ela pode ainda não existir:
 * a escolha é repetida até o serviço abri-la. Devolve o último estado visto
 * (`PROCESSANDO` ou `AGUARDANDO_FORMA` quando as tentativas acabam antes do desfecho).
 */
export async function pagarReserva(
  reservaId: string,
  forma: FormaPagamento,
  token: string,
  { intervaloMs = 1000, tentativasMax = 90, sinal }: OpcoesAcompanhamento = {},
): Promise<StatusPagamento> {
  let escolhida = false
  let ultimo: StatusPagamento = 'AGUARDANDO_FORMA'
  for (let tentativa = 0; tentativa < tentativasMax; tentativa++) {
    if (tentativa > 0) await esperar(intervaloMs, sinal)
    try {
      if (!escolhida) {
        const r = await escolherForma(reservaId, forma, token, sinal)
        if (r === 'sem-transacao') continue
        escolhida = true
      }
      const pagamento = await consultarPagamento(reservaId, token, sinal)
      if (pagamento === null) continue
      ultimo = pagamento.status
      if (FINAIS.has(ultimo)) return ultimo
    } catch (erro) {
      if (!passageira(erro)) throw erro
    }
  }
  return ultimo
}
