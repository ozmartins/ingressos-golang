import type { Relacionado } from '../api/recursos'
import { SeletorRelacionado } from './SeletorRelacionado'

interface Props {
  id: string
  relacionado: Relacionado
  valor: string
  invalido: boolean
  descritoPor?: string
  /** Parâmetros extras da listagem; `null` enquanto o campo do qual este depende está vazio. */
  filtro?: Record<string, string> | null
  onMudar: (valor: string) => void
}

/** Escolha de uma entidade relacionada num formulário (lista com rolagem infinita). */
export function CampoRelacionado({ id, relacionado, valor, invalido, descritoPor, filtro, onMudar }: Props) {
  return (
    <SeletorRelacionado
      id={id}
      relacionado={relacionado}
      valor={valor}
      onMudar={onMudar}
      rotuloVazio="Selecione"
      filtro={filtro}
      aguardando={relacionado.filtradoPor?.aviso}
      invalido={invalido}
      descritoPor={descritoPor}
    />
  )
}
