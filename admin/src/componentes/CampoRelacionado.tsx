import type { Relacionado } from '../api/recursos'
import { useRelacionados } from './useRelacionados'

interface Props {
  id: string
  relacionado: Relacionado
  valor: string
  invalido: boolean
  descritoPor?: string
  onMudar: (valor: string) => void
}

/** Select de entidades relacionadas; se a listagem falhar, cai para um campo de texto (UUID). */
export function CampoRelacionado({ id, relacionado, valor, invalido, descritoPor, onMudar }: Props) {
  const estado = useRelacionados(relacionado.recurso)
  if (estado.fase === 'erro') {
    return (
      <input
        type="text"
        id={id}
        value={valor}
        placeholder="Id (UUID)"
        aria-invalid={invalido}
        aria-describedby={descritoPor}
        onChange={(e) => onMudar(e.target.value)}
      />
    )
  }
  const opcoes = estado.fase === 'ok' ? estado.opcoes : []
  const atualFora = valor !== '' && !opcoes.some((o) => o.valor === valor)
  return (
    <select
      id={id}
      value={valor}
      aria-invalid={invalido}
      aria-describedby={descritoPor}
      disabled={estado.fase === 'carregando'}
      onChange={(e) => onMudar(e.target.value)}
    >
      <option value="">{estado.fase === 'carregando' ? 'Carregando…' : 'Selecione'}</option>
      {atualFora && <option value={valor}>{valor}</option>}
      {opcoes.map((o) => (
        <option key={o.valor} value={o.valor}>
          {o.rotulo}
        </option>
      ))}
    </select>
  )
}
