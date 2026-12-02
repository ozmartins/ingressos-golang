import type { ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { useSessao } from './ContextoSessao'

/** Só mostra os filhos com sessão; sem sessão, convida a entrar e guarda a rota atual. */
export function ExigeSessao({ children }: { children: ReactNode }) {
  const { autenticada, entrar } = useSessao()
  const local = useLocation()
  if (autenticada) return <>{children}</>
  return (
    <div className="pagina">
      <div className="cartao estado">
        <h1>Entre para continuar</h1>
        <p>Esta operação exige autenticação. Você voltará a esta tela depois de entrar.</p>
        <button
          type="button"
          className="botao botao--primario"
          onClick={() => void entrar(`${local.pathname}${local.search}`)}
        >
          Entrar
        </button>
      </div>
    </div>
  )
}
