import { useLocation } from 'react-router-dom'
import { useSessao } from '../sessao/ContextoSessao'

export function Cabecalho({ onAbrirMenu, menuAberto }: { onAbrirMenu: () => void; menuAberto: boolean }) {
  const { autenticada, usuario, entrar, sair } = useSessao()
  const local = useLocation()
  return (
    <header className="cabecalho">
      <button
        type="button"
        className="botao botao--pequeno botao-menu"
        aria-label="Abrir menu"
        aria-expanded={menuAberto}
        aria-controls="menu-lateral"
        onClick={onAbrirMenu}
      >
        ☰
      </button>
      <span className="cabecalho__titulo">Painel administrativo</span>
      <div className="cabecalho__sessao">
        {autenticada ? (
          <>
            <span className="cabecalho__usuario">{usuario}</span>
            <button type="button" className="botao botao--pequeno" onClick={sair}>
              Sair
            </button>
          </>
        ) : (
          <>
            <span>Visitante</span>
            <button
              type="button"
              className="botao botao--pequeno botao--primario"
              onClick={() => void entrar(`${local.pathname}${local.search}`)}
            >
              Entrar
            </button>
          </>
        )}
      </div>
    </header>
  )
}
