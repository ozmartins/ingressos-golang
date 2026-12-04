import type { Cinema, Filme, Ingresso, Sala, SessaoCatalogo, StatusIngresso } from '../api/tipos'
import type { DadosPdf } from './ingressoPdf'

/** O que a página mostra de cada sessão comprada, já com nomes resolvidos no catálogo. */
export interface DetalheSessao {
  filmeTitulo: string
  classificacao?: string
  posterUrl: string | null
  cinemaNome: string
  sala: number
  /** ISO 8601 do início da sessão. */
  inicio: string
}

export interface IngressoDetalhado {
  ingresso: Ingresso
  /** `null` quando o ingresso não traz a sessão ou ela não pôde ser resolvida. */
  sessao: DetalheSessao | null
  poltronas: string[]
}

/** Consultas ao catálogo; cada uma devolve `null` para recurso inexistente. */
export interface ConsultasCatalogo {
  sessao: (id: string) => Promise<SessaoCatalogo | null>
  filme: (id: string) => Promise<Filme | null>
  sala: (id: string) => Promise<Sala | null>
  cinema: (id: string) => Promise<Cinema | null>
}

/** Memoriza por id (a promessa, para não repetir consultas concorrentes). */
function memorizar<T>(f: (id: string) => Promise<T>): (id: string) => Promise<T> {
  const cache = new Map<string, Promise<T>>()
  return (id) => {
    let p = cache.get(id)
    if (!p) {
      p = f(id)
      cache.set(id, p)
    }
    return p
  }
}

async function detalhar(sessaoId: string, c: ConsultasCatalogo): Promise<DetalheSessao | null> {
  const sessao = await c.sessao(sessaoId)
  if (!sessao) return null
  const [filme, sala] = await Promise.all([c.filme(sessao.filme_id), c.sala(sessao.sala_id)])
  if (!filme || !sala) return null
  const cinema = await c.cinema(sala.cinema_id)
  if (!cinema) return null
  return {
    filmeTitulo: filme.titulo,
    ...(filme.classificacao_etaria ? { classificacao: filme.classificacao_etaria } : {}),
    posterUrl: filme.imagem_url ?? null,
    cinemaNome: cinema.nome,
    sala: sala.numero,
    inicio: sessao.data_hora_inicio,
  }
}

/**
 * Resolve, no catálogo, a sessão de cada ingresso (filme, cinema, sala, horário).
 * Cada sessão, filme, sala e cinema é consultado uma vez só. Uma falha ao detalhar
 * não derruba a lista: o ingresso aparece sem os detalhes.
 */
export async function detalharIngressos(ingressos: Ingresso[], consultas: ConsultasCatalogo): Promise<IngressoDetalhado[]> {
  const c: ConsultasCatalogo = {
    sessao: memorizar(consultas.sessao),
    filme: memorizar(consultas.filme),
    sala: memorizar(consultas.sala),
    cinema: memorizar(consultas.cinema),
  }
  const porSessao = memorizar((id: string) => detalhar(id, c).catch(() => null))
  return Promise.all(
    ingressos.map(async (ingresso) => ({
      ingresso,
      sessao: ingresso.sessao_id ? await porSessao(ingresso.sessao_id) : null,
      poltronas: ingresso.poltronas ?? [],
    })),
  )
}

export type FiltroIngressos = 'TODOS' | StatusIngresso

export const ROTULO_STATUS_INGRESSO: Record<StatusIngresso, string> = {
  VALIDO: 'Válido',
  UTILIZADO: 'Utilizado',
  CANCELADO: 'Cancelado',
}

/**
 * Ordem de exibição: válidos de sessões futuras primeiro (a mais próxima no topo),
 * depois os demais do mais recente para o mais antigo (início da sessão ou, sem ela, a emissão).
 */
export function ordenarIngressos(lista: IngressoDetalhado[], agora: number = Date.now()): IngressoDetalhado[] {
  const instante = (i: IngressoDetalhado) => new Date(i.sessao?.inicio ?? i.ingresso.criado_em).getTime()
  const proximo = (i: IngressoDetalhado) => i.ingresso.status === 'VALIDO' && i.sessao !== null && instante(i) >= agora
  return [...lista].sort((a, b) => {
    const pa = proximo(a)
    const pb = proximo(b)
    if (pa !== pb) return pa ? -1 : 1
    return pa ? instante(a) - instante(b) : instante(b) - instante(a)
  })
}

export function filtrarIngressos(lista: IngressoDetalhado[], filtro: FiltroIngressos): IngressoDetalhado[] {
  return filtro === 'TODOS' ? lista : lista.filter((i) => i.ingresso.status === filtro)
}

/**
 * Dados do PDF de um ingresso válido, ou `null` quando falta algo para montá-lo
 * (sessão não resolvida, poltronas ou valor pago desconhecidos). O valor é o que
 * foi pago, não o preço atual da sessão; o preço por assento é o total dividido
 * pelo número de assentos.
 */
export function dadosPdf(item: IngressoDetalhado): DadosPdf | null {
  const { ingresso, sessao, poltronas } = item
  const valor = ingresso.valor_total
  if (ingresso.status !== 'VALIDO' || !sessao || poltronas.length === 0 || typeof valor !== 'number' || !(valor > 0)) return null
  const totalCentavos = Math.round(valor * 100)
  return {
    reservaId: ingresso.reserva_id,
    filmeTitulo: sessao.filmeTitulo,
    ...(sessao.classificacao ? { classificacao: sessao.classificacao } : {}),
    cinemaNome: sessao.cinemaNome,
    sala: sessao.sala,
    inicio: sessao.inicio,
    rotulos: poltronas,
    precoCentavos: Math.round(totalCentavos / poltronas.length),
    taxaCentavos: 0,
    totalCentavos,
  }
}
