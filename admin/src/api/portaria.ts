import { chamar, type Base } from './cliente'

/** Desfecho da validação de um ingresso na portaria (`POST /api/v1/ingressos/validar`). */
export type Veredito =
  /** 200: entrada autorizada; o ingresso passou a UTILIZADO agora. */
  | { tipo: 'autorizado'; mensagem: string; ingressoId: string; utilizadoEm: string }
  /** 409: já utilizado antes (o instante original não muda). */
  | { tipo: 'ja-utilizado'; mensagem: string }
  /** 404: malformado, assinatura inválida ou inexistente (indistinguíveis de propósito). */
  | { tipo: 'desconhecido'; mensagem: string }
  /** 401: token ausente ou expirado. */
  | { tipo: 'nao-autenticado' }
  /** 403: token válido sem o papel `portaria-validar`. */
  | { tipo: 'sem-permissao' }
  /** 429: muitas validações seguidas; `segundos` vem do `Retry-After`. */
  | { tipo: 'limite'; segundos: number | null }
  /** 422 ou qualquer outra resposta inesperada. */
  | { tipo: 'erro'; status: number }

function campo(corpo: unknown, nome: string): string | undefined {
  if (typeof corpo !== 'object' || corpo === null) return undefined
  const v = (corpo as Record<string, unknown>)[nome]
  return typeof v === 'string' ? v : undefined
}

function lerJson(texto: string): unknown {
  try {
    return JSON.parse(texto) as unknown
  } catch {
    return null
  }
}

/** Valida (e dá baixa em) um ingresso pelo código assinado. Lança `FalhaRequisicao` em falha de rede/tempo. */
export async function validarIngresso(fetchFn: typeof fetch, base: Base, token: string, codigo: string): Promise<Veredito> {
  const bruta = await chamar(fetchFn, `${base.notificacao}/api/v1/ingressos/validar`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ codigo_qr: codigo }),
  })
  const corpo = lerJson(bruta.texto)
  switch (bruta.status) {
    case 200:
      return {
        tipo: 'autorizado',
        mensagem: campo(corpo, 'mensagem') ?? 'Entrada autorizada.',
        ingressoId: campo(corpo, 'ingresso_id') ?? '',
        utilizadoEm: campo(corpo, 'utilizado_em') ?? '',
      }
    case 409:
      return { tipo: 'ja-utilizado', mensagem: campo(corpo, 'mensagem') ?? 'Ingresso já utilizado anteriormente.' }
    case 404:
      return { tipo: 'desconhecido', mensagem: campo(corpo, 'mensagem') ?? 'Ingresso não encontrado.' }
    case 401:
      return { tipo: 'nao-autenticado' }
    case 403:
      return { tipo: 'sem-permissao' }
    case 429: {
      const segundos = Number(bruta.retryAfter)
      return { tipo: 'limite', segundos: Number.isFinite(segundos) && segundos > 0 ? segundos : null }
    }
    default:
      return { tipo: 'erro', status: bruta.status }
  }
}
