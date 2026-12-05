import { formatarCentavos, formatarDiaDe, formatarHora } from './formatar'
import type { ReservaPagamento } from './reservaPagamento'

export const AVISO_PORTARIA = 'Apresente o código do ingresso na portaria. O mesmo código vale para todos os assentos deste pedido e só pode ser usado uma vez.'

export interface IngressoDoAssento {
  assento: string
  filme: string
  classificacao?: string
  cinema: string
  sala: string
  dia: string
  horario: string
}

export interface IngressoPdf {
  codigoPedido: string
  /** Código assinado emitido pelo serviço de ingresso, validado na portaria. */
  codigoIngresso: string
  nomeArquivo: string
  aviso: string
  resumo: { quantidade: number; ingressos: string; taxa: string; total: string }
  /** Um por assento, em ordem de fileira e número. */
  ingressos: IngressoDoAssento[]
}

/** "A10" → fileira "A", número 10; rótulos fora do padrão ficam por último, em ordem alfabética. */
function compararAssentos(a: string, b: string): number {
  const ma = /^([A-Za-z]+)(\d+)$/.exec(a)
  const mb = /^([A-Za-z]+)(\d+)$/.exec(b)
  if (ma && mb) return ma[1].localeCompare(mb[1]) || Number(ma[2]) - Number(mb[2])
  if (ma) return -1
  if (mb) return 1
  return a.localeCompare(b)
}

/** O que o PDF precisa de uma compra; a reserva da página de pagamento já tem esse formato. */
export type DadosPdf = Pick<
  ReservaPagamento,
  'reservaId' | 'filmeTitulo' | 'classificacao' | 'cinemaNome' | 'sala' | 'inicio' | 'rotulos' | 'precoCentavos' | 'taxaCentavos' | 'totalCentavos'
>

/** Código curto do pedido, derivado da reserva (mesma reserva → mesmo código): "ING-" + 8 caracteres. Não é prova de validade. */
export function codigoPedido(dados: Pick<DadosPdf, 'reservaId'>): string {
  const base = dados.reservaId.replace(/[^0-9a-zA-Z]/g, '').toUpperCase()
  return `ING-${base.padEnd(8, '0').slice(0, 8)}`
}

const dois = (n: number) => String(n).padStart(2, '0')

/** "ingresso-duna-15-11-1600.pdf": título sem acentos, só [a-z0-9-], até 40 caracteres. */
export function nomeArquivoIngresso(reserva: Pick<DadosPdf, 'filmeTitulo' | 'inicio'>): string {
  const titulo =
    reserva.filmeTitulo
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40)
      .replace(/-+$/g, '') || 'filme'
  const inicio = new Date(reserva.inicio)
  return `ingresso-${titulo}-${dois(inicio.getDate())}-${dois(inicio.getMonth() + 1)}-${dois(inicio.getHours())}${dois(inicio.getMinutes())}.pdf`
}

/**
 * Conteúdo do documento já formatado: um ingresso por assento, resumo de valores,
 * o código emitido pelo serviço de ingresso (`codigoIngresso`) e o aviso. Sem dado de cartão.
 */
export function montarIngressos(reserva: DadosPdf, codigoIngresso: string): IngressoPdf {
  const inicio = new Date(reserva.inicio)
  const comum = {
    filme: reserva.filmeTitulo,
    ...(reserva.classificacao ? { classificacao: reserva.classificacao } : {}),
    cinema: reserva.cinemaNome,
    sala: `Sala ${reserva.sala}`,
    dia: formatarDiaDe(inicio),
    horario: formatarHora(inicio),
  }
  return {
    codigoPedido: codigoPedido(reserva),
    codigoIngresso,
    nomeArquivo: nomeArquivoIngresso(reserva),
    aviso: AVISO_PORTARIA,
    resumo: {
      quantidade: reserva.rotulos.length,
      ingressos: formatarCentavos(reserva.precoCentavos * reserva.rotulos.length),
      taxa: formatarCentavos(reserva.taxaCentavos),
      total: formatarCentavos(reserva.totalCentavos),
    },
    ingressos: [...reserva.rotulos].sort(compararAssentos).map((assento) => ({ assento, ...comum })),
  }
}
