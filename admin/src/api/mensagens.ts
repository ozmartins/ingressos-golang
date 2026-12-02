import { FalhaRequisicao, TIMEOUT_MS, type RespostaApi } from './cliente'

/** Erro da API (ou de rede) pronto para exibir: sem JSON cru. */
export interface ErroApi {
  /** Código HTTP; 0 quando não houve resposta (rede/timeout). */
  status: number
  titulo: string
  detalhe?: string
  /** Mensagens por campo (chave do corpo JSON), vindas de `errors[]`. */
  porCampo: Record<string, string>
  /** Mensagens sem campo associado. */
  geral: string[]
}

const TITULOS_PADRAO: Record<number, string> = {
  400: 'Entrada inválida',
  401: 'Sessão expirada ou ausente: entre novamente',
  403: 'Sem permissão para esta operação',
  404: 'Não encontrado',
  409: 'Conflito: a operação não pode ser concluída',
  503: 'Serviço indisponível',
}

function ehObjeto(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
}

export function erroDeResposta(resposta: RespostaApi): ErroApi {
  const { status, corpo } = resposta
  const padrao = TITULOS_PADRAO[status] ?? 'Erro ao processar a solicitação'
  const erro: ErroApi = { status, titulo: padrao, porCampo: {}, geral: [] }
  if (typeof corpo === 'string' && corpo.trim() !== '') {
    erro.detalhe = corpo.trim()
    return erro
  }
  if (!ehObjeto(corpo)) return erro
  if (typeof corpo.title === 'string' && corpo.title !== '') erro.titulo = corpo.title
  if (typeof corpo.detail === 'string' && corpo.detail !== '') erro.detalhe = corpo.detail
  if (Array.isArray(corpo.errors)) {
    for (const item of corpo.errors) {
      if (!ehObjeto(item)) continue
      const mensagem = typeof item.mensagem === 'string' ? item.mensagem : ''
      if (mensagem === '') continue
      if (typeof item.campo === 'string' && item.campo !== '') erro.porCampo[item.campo] = mensagem
      else erro.geral.push(mensagem)
    }
  }
  return erro
}

export function erroDeFalha(falha: FalhaRequisicao): ErroApi {
  const titulo =
    falha.tipo === 'timeout'
      ? `Tempo esgotado: o serviço não respondeu em ${TIMEOUT_MS / 1000} s`
      : 'Serviço indisponível: não foi possível conectar ao catálogo'
  return { status: 0, titulo, porCampo: {}, geral: [] }
}

/** Texto único para avisos e banners. */
export function mensagemDoErro(erro: ErroApi): string {
  const partes = [erro.titulo]
  if (erro.detalhe !== undefined && erro.detalhe !== erro.titulo) partes.push(erro.detalhe)
  partes.push(...erro.geral)
  for (const [campo, mensagem] of Object.entries(erro.porCampo)) partes.push(`${campo}: ${mensagem}`)
  return partes.join(' — ')
}

export function ehFalhaDeRede(e: unknown): e is FalhaRequisicao {
  return e instanceof FalhaRequisicao
}
