import {
  CAMPO_FILEIRA_ASSENTOS,
  CAMPO_FILEIRA_LETRA,
  CAMPO_FILEIRA_TIPO,
  converter,
  montarCorpo,
  type CampoDef,
} from './formularios'
import type { ErroApi } from './mensagens'
import type { Registro } from './valores'

/** Linha do editor de fileiras (tudo como texto, como digitado). */
export interface FileiraForm {
  fileira: string
  assentos: string
  tipo: string
}

export interface ValoresForm {
  /** Valor de cada campo, como texto (lógicos: "true"/"false"; data/hora: AAAA-MM-DDTHH:mm). */
  campos: Record<string, string>
  fileiras: FileiraForm[]
}

export const FILEIRA_VAZIA: FileiraForm = { fileira: '', assentos: '', tipo: 'NORMAL' }

const doisDigitos = (n: number) => String(n).padStart(2, '0')

/** ISO (UTC) → valor de `<input type="datetime-local">` no fuso do navegador. */
export function isoParaLocal(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}T${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`
}

function comoTexto(campo: CampoDef, v: unknown): string {
  if (v === undefined || v === null) return ''
  if (campo.tipo === 'datahora') return typeof v === 'string' ? isoParaLocal(v) : ''
  if (typeof v === 'boolean') return v ? 'true' : 'false'
  return String(v)
}

export function valoresIniciais(campos: CampoDef[], registro?: Registro): ValoresForm {
  const valores: Record<string, string> = {}
  for (const c of campos) {
    if (c.tipo === 'fileiras') continue
    valores[c.chave] =
      registro !== undefined ? comoTexto(c, registro[c.chave]) : (c.valorPadrao ?? '')
  }
  return { campos: valores, fileiras: [{ ...FILEIRA_VAZIA }] }
}

export interface ResultadoValidacao {
  erros: Record<string, string>
  /** Presente somente quando não há erros. */
  corpo?: Record<string, unknown>
}

export function validarTudo(campos: CampoDef[], valores: ValoresForm): ResultadoValidacao {
  const erros: Record<string, string> = {}
  const respostas: Record<string, unknown> = {}

  for (const c of campos) {
    if (c.tipo === 'fileiras') {
      const r = validarFileiras(valores.fileiras)
      if ('erro' in r) erros[c.chave] = r.erro
      else respostas[c.chave] = r.valor
      continue
    }
    const r = converter(c, valores.campos[c.chave] ?? '')
    if ('erro' in r) erros[c.chave] = r.erro
    else if (!c.local) respostas[c.chave] = r.valor
  }

  if (Object.keys(erros).length > 0) return { erros }
  return { erros, corpo: montarCorpo(campos.filter((c) => !c.local), respostas) }
}

function validarFileiras(linhas: FileiraForm[]): { valor: unknown[] } | { erro: string } {
  const preenchidas = linhas.filter((l) => l.fileira.trim() !== '' || l.assentos.trim() !== '')
  if (preenchidas.length === 0) return { erro: 'informe ao menos uma fileira' }
  const valor: unknown[] = []
  const problemas: string[] = []
  preenchidas.forEach((l, i) => {
    const letra = converter(CAMPO_FILEIRA_LETRA, l.fileira)
    const assentos = converter(CAMPO_FILEIRA_ASSENTOS, l.assentos)
    const tipo = converter(CAMPO_FILEIRA_TIPO, l.tipo)
    for (const [nome, r] of [['letra', letra], ['assentos', assentos], ['tipo', tipo]] as const) {
      if ('erro' in r) problemas.push(`fileira ${i + 1} (${nome}): ${r.erro}`)
    }
    if ('valor' in letra && 'valor' in assentos && 'valor' in tipo) {
      valor.push({ fileira: letra.valor, assentos: assentos.valor, tipo: tipo.valor ?? 'NORMAL' })
    }
  })
  return problemas.length > 0 ? { erro: problemas.join('; ') } : { valor }
}

/**
 * Distribui o erro da API entre os campos do formulário (junto de cada campo) e as
 * mensagens gerais (campos desconhecidos e erros sem campo).
 */
export function mapearErrosApi(
  erro: ErroApi,
  campos: CampoDef[],
): { porCampo: Record<string, string>; geral: string[] } {
  const chaves = new Set(campos.map((c) => c.chave))
  const porCampo: Record<string, string> = {}
  const geral = [...erro.geral]
  for (const [campo, mensagem] of Object.entries(erro.porCampo)) {
    const chave = campo.split(/[.[]/)[0]
    if (chaves.has(chave)) porCampo[chave] = mensagem
    else geral.push(`${campo}: ${mensagem}`)
  }
  return { porCampo, geral }
}
