export type StatusFilme = 'EM_CARTAZ' | 'BREVE' | 'FORA_DE_CARTAZ'

export interface Filme {
  id: string
  titulo: string
  sinopse?: string
  duracao_minutos: number
  classificacao_etaria: string
  genero: string
  imagem_url?: string
  status: StatusFilme
}

export interface Cinema {
  id: string
  nome: string
  cidade: string
  estado: string
  endereco: string
  /** URL remota do logo; `null` quando o cinema não tem logo. */
  logo_url?: string | null
  ativo: boolean
}

export interface Paginacao {
  pagina: number
  tamanho: number
  total: number
  tem_proxima: boolean
}

export interface PaginaApi<T> {
  itens: T[]
  pagina: Paginacao
}

export type TipoTela = '2D' | '3D' | 'IMAX' | 'VIP'

export type Idioma = 'DUBLADO' | 'LEGENDADO'

export interface Sala {
  id: string
  cinema_id: string
  numero: number
  tipo_tela: TipoTela
  capacidade_total: number
  ativo: boolean
}

/** Sessão da grade pública, já com filme, cinema e sala resolvidos. */
export interface SessaoNaGrade {
  id: string
  filme_id: string
  filme_titulo: string
  cinema_id: string
  cinema_nome: string
  sala_numero: number
  tipo_tela: TipoTela
  /** ISO 8601 (UTC). */
  data_hora_inicio: string
  idioma: Idioma
  /** Decimal exato em texto, p. ex. "42.00". */
  preco_base: string
}

export type TipoPoltrona = 'NORMAL' | 'PCD' | 'NAMORADEIRA'

export type StatusPoltrona = 'LIVRE' | 'RESERVADA' | 'OCUPADA'

/** Poltrona (assento) da sessão, como o estoque a devolve. */
export interface Poltrona {
  /** Identidade no escopo da sessão, p. ex. "B4". */
  rotulo: string
  fileira: string
  numero: number
  tipo: TipoPoltrona
  status: StatusPoltrona
}

export interface MapaPoltronas {
  sessao_id: string
  poltronas: Poltrona[]
}

export interface RespostaBloqueio {
  reserva_id: string
  /** ISO 8601: instante em que a reserva pendente expira. */
  expira_em: string
  mensagem: string
}

/** Erro no formato RFC 9457 devolvido pelo estoque. */
export interface Problem {
  type: string
  title: string
  status: number
  detail?: string
  metadata?: Record<string, string>
}

export type FormaPagamento = 'PIX' | 'CARTAO_CREDITO'

export type StatusPagamento = 'AGUARDANDO_FORMA' | 'PROCESSANDO' | 'PAGO' | 'RECUSADO' | 'CANCELADO' | 'PENDENTE_VERIFICACAO' | 'ESTORNADO'

/** Transação de pagamento de uma reserva, como o serviço de pagamento a devolve. */
export interface Pagamento {
  transacao_id: string
  reserva_id: string
  status: StatusPagamento
  valor_total: number
  forma_pagamento?: FormaPagamento
  /** ISO 8601: prazo da reserva. */
  expira_em: string
  criado_em: string
}

export type StatusIngresso = 'VALIDO' | 'UTILIZADO' | 'CANCELADO'

/** Ingresso digital emitido pelo serviço de ingresso após o pagamento aprovado (um por reserva). */
export interface Ingresso {
  ingresso_id: string
  reserva_id: string
  /** Código assinado apresentado na portaria. */
  codigo_qr: string
  status: StatusIngresso
  criado_em: string
  /** Sessão comprada; `null` (ou ausente) em ingressos emitidos antes de o serviço de ingresso recebê-la. */
  sessao_id?: string | null
  /** Rótulos das poltronas da reserva; vazia quando desconhecidos. */
  poltronas?: string[]
  /** Valor pago pela reserva inteira, em reais; `null` (ou ausente) em ingressos antigos. */
  valor_total?: number | null
}

/** Sessão como o catálogo a devolve em `GET /api/v1/sessoes/{id}` (sem nomes resolvidos). */
export interface SessaoCatalogo {
  id: string
  filme_id: string
  sala_id: string
  /** ISO 8601 (UTC). */
  data_hora_inicio: string
  idioma: Idioma
  preco_base: string
  status: string
}
