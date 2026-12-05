import { RELACIONADOS_DE_FILTRO, type ConfigRecurso, type Filtro } from '../api/recursos'
import { SeletorRelacionado } from './SeletorRelacionado'

interface Props {
  recurso: ConfigRecurso
  valores: URLSearchParams
  onMudar: (chave: string, valor: string) => void
}

function FiltroRelacionado({ filtro, valor, onMudar }: { filtro: Filtro; valor: string; onMudar: (v: string) => void }) {
  return (
    <SeletorRelacionado
      id={`filtro-${filtro.chave}`}
      relacionado={RELACIONADOS_DE_FILTRO[filtro.relacionado!]}
      valor={valor}
      onMudar={onMudar}
      onMudarTexto={(v) => onMudar(v.trim())}
      rotuloVazio="Todos"
    />
  )
}

export function Filtros({ recurso, valores, onMudar }: Props) {
  if (recurso.filtros.length === 0) return null
  const ativos = recurso.filtros.some((f) => (valores.get(f.chave) ?? '') !== '')
  return (
    <form className="filtros cartao" role="search" aria-label={`Filtrar ${recurso.rotulo.toLowerCase()}`} onSubmit={(e) => e.preventDefault()}>
      {recurso.filtros.map((f) => {
        const valor = valores.get(f.chave) ?? ''
        return (
          <div className="campo" key={f.chave}>
            <label htmlFor={`filtro-${f.chave}`}>{f.rotulo}</label>
            {f.tipo === 'opcao' && (
              <select id={`filtro-${f.chave}`} value={valor} onChange={(e) => onMudar(f.chave, e.target.value)}>
                <option value="">Todos</option>
                {f.opcoes?.map((o) => (
                  <option key={o.valor} value={o.valor}>
                    {o.rotulo}
                  </option>
                ))}
              </select>
            )}
            {f.tipo === 'data' && (
              <input type="date" id={`filtro-${f.chave}`} value={valor} onChange={(e) => onMudar(f.chave, e.target.value)} />
            )}
            {f.tipo === 'relacionado' && (
              <FiltroRelacionado filtro={f} valor={valor} onMudar={(v) => onMudar(f.chave, v)} />
            )}
          </div>
        )
      })}
      {ativos && (
        <button
          type="button"
          className="botao botao--pequeno"
          onClick={() => recurso.filtros.forEach((f) => onMudar(f.chave, ''))}
        >
          Limpar filtros
        </button>
      )}
    </form>
  )
}
