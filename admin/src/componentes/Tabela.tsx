import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { ConfigRecurso } from '../api/recursos'
import { texto, type Registro } from '../api/valores'

interface Props {
  recurso: ConfigRecurso
  itens: Registro[]
  /** Coluna extra de ações (Editar/Remover), à direita. */
  acoes?: (item: Registro) => ReactNode
}

export function Tabela({ recurso, itens, acoes }: Props) {
  return (
    <div className="tabela-contorno" tabIndex={0} role="region" aria-label={`Tabela de ${recurso.rotulo.toLowerCase()}`}>
      <table className="tabela">
        <caption className="somente-leitor">{recurso.rotulo}</caption>
        <thead>
          <tr>
            {recurso.colunas.map((c) => (
              <th key={c.titulo} scope="col">
                {c.titulo}
              </th>
            ))}
            {acoes && (
              <th scope="col" className="tabela__acoes">
                Ações
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {itens.map((item, i) => {
            const id = texto(item, 'id')
            return (
              <tr key={id ?? i}>
                {recurso.colunas.map((c, j) => {
                  const valor = c.valor(item)
                  return (
                    <td key={c.titulo}>
                      {j === 0 && id !== undefined ? (
                        <Link to={`${recurso.rota}/${encodeURIComponent(id)}`}>{valor || id}</Link>
                      ) : (
                        valor
                      )}
                    </td>
                  )
                })}
                {acoes && <td className="tabela__acoes">{acoes(item)}</td>}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
