// Formatação de valores do catálogo para exibição (células, detalhes). Sempre devolve string.

export type Registro = Record<string, unknown>

export function ehObjeto(x: unknown): x is Registro {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
}

const ROTULOS: Record<string, string> = {
  EM_CARTAZ: 'Em cartaz',
  BREVE: 'Em breve',
  FORA_DE_CARTAZ: 'Fora de cartaz',
  AGENDADA: 'Agendada',
  EM_ANDAMENTO: 'Em andamento',
  FINALIZADA: 'Finalizada',
  CANCELADA: 'Cancelada',
  DUBLADO: 'Dublado',
  LEGENDADO: 'Legendado',
  NORMAL: 'Normal',
  PCD: 'PCD',
  NAMORADEIRA: 'Namoradeira',
}

export function texto(o: Registro, chave: string): string | undefined {
  const v = o[chave]
  return typeof v === 'string' && v !== '' ? v : undefined
}

export function numero(o: Registro, chave: string): number | undefined {
  const v = o[chave]
  return typeof v === 'number' ? v : undefined
}

export function rotulo(v: unknown): string {
  return typeof v === 'string' ? (ROTULOS[v] ?? v) : ''
}

export function dataHora(v: unknown, fuso?: string): string {
  if (typeof v !== 'string') return ''
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return v
  return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: fuso })
}

export function preco(v: unknown): string {
  if (typeof v !== 'string' || v === '') return ''
  return /^\d+(\.\d+)?$/.test(v) ? `R$ ${v.replace('.', ',')}` : v
}

export function juntar(partes: Array<string | undefined>, separador = ' · '): string {
  return partes.filter((p): p is string => p !== undefined && p !== '').join(separador)
}

export function situacao(o: Registro, positivo: string, negativo: string): string {
  return o.ativo === false ? negativo : positivo
}

export function duracao(o: Registro): string {
  const n = numero(o, 'duracao_minutos')
  return n === undefined ? '' : `${n} min`
}

export function formatarFileiras(valor: unknown): string {
  if (!Array.isArray(valor)) return ''
  return valor
    .filter(ehObjeto)
    .map((f) => {
      const tipo = texto(f, 'tipo')
      const extra = tipo && tipo !== 'NORMAL' ? ` ${rotulo(tipo)}` : ''
      return `${texto(f, 'fileira') ?? '?'} (${numero(f, 'assentos') ?? '?'}${extra})`
    })
    .join(', ')
}
