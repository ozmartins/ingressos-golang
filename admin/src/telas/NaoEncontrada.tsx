import { Link } from 'react-router-dom'

export function NaoEncontrada() {
  return (
    <div className="pagina">
      <h1>Página não encontrada</h1>
      <p>O endereço acessado não existe neste painel.</p>
      <p>
        <Link to="/filmes">Voltar ao início</Link>
      </p>
    </div>
  )
}
