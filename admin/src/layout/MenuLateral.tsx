import { NavLink } from 'react-router-dom'
import { ORDEM_RECURSOS, RECURSOS } from '../api/recursos'

export function MenuLateral({ aberto, onNavegar }: { aberto: boolean; onNavegar: () => void }) {
  return (
    <nav id="menu-lateral" className={`menu${aberto ? ' menu--aberto' : ''}`} aria-label="Navegação principal">
      <div className="menu__marca">Cinema · Admin</div>
      <ul className="menu__lista">
        {ORDEM_RECURSOS.map((r) => (
          <li key={r}>
            <NavLink className="menu__link" to={RECURSOS[r].rota} onClick={onNavegar}>
              {RECURSOS[r].rotulo}
            </NavLink>
          </li>
        ))}
        <li>
          <NavLink className="menu__link" to="/portaria" onClick={onNavegar}>
            Portaria
          </NavLink>
        </li>
        <li>
          <NavLink className="menu__link" to="/estado" onClick={onNavegar}>
            Estado do serviço
          </NavLink>
        </li>
      </ul>
    </nav>
  )
}
