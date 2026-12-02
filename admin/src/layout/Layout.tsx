import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { Cabecalho } from './Cabecalho'
import { MenuLateral } from './MenuLateral'

export function Layout() {
  const [menuAberto, setMenuAberto] = useState(false)
  return (
    <div className="painel">
      <a className="somente-leitor" href="#conteudo">
        Ir para o conteúdo
      </a>
      <Cabecalho menuAberto={menuAberto} onAbrirMenu={() => setMenuAberto((a) => !a)} />
      <MenuLateral aberto={menuAberto} onNavegar={() => setMenuAberto(false)} />
      {menuAberto && <div className="menu-fundo" onClick={() => setMenuAberto(false)} aria-hidden="true" />}
      <main id="conteudo" className="conteudo" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  )
}
