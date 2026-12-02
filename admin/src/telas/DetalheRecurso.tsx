import { Link, useNavigate, useParams } from 'react-router-dom'
import { obter } from '../api/catalogo'
import { ErroCarga, Carregando } from '../componentes/Estado'
import { useRemocao } from '../componentes/useRemocao'
import { useRemoto } from '../componentes/useRemoto'
import { useSessao } from '../sessao/ContextoSessao'
import { useConfigRecurso } from './RotaRecurso'

export function DetalheRecurso() {
  const recurso = useConfigRecurso()
  const { id = '' } = useParams()
  const { ctx, autenticada } = useSessao()
  const navegar = useNavigate()
  const { estado, recarregar } = useRemoto(() => obter(ctx, recurso.controller, id), `${recurso.controller}/${id}`)
  const remocao = useRemocao(recurso, () => navegar(recurso.rota))

  return (
    <div className="pagina">
      <p className="migalhas">
        <Link to={recurso.rota}>{recurso.rotulo}</Link> / detalhe
      </p>
      {estado.fase === 'carregando' && <Carregando />}
      {estado.fase === 'erro' && (
        <ErroCarga
          erro={{ ...estado.erro, titulo: estado.erro.status === 404 ? `${recurso.rotuloSingular[0].toUpperCase()}${recurso.rotuloSingular.slice(1)} não encontrad${recurso.artigo}.` : estado.erro.titulo }}
          onTentarDeNovo={estado.erro.status === 404 ? undefined : recarregar}
        />
      )}
      {estado.fase === 'ok' && (
        <>
          <div className="pagina__topo">
            <h1>{recurso.tituloRegistro(estado.dados)}</h1>
            {autenticada && (
              <div className="pagina__acoes">
                <Link className="botao" to={`${recurso.rota}/${encodeURIComponent(id)}/editar`}>
                  Editar
                </Link>
                <button type="button" className="botao botao--perigo" onClick={() => remocao.solicitar(estado.dados)}>
                  Remover
                </button>
              </div>
            )}
          </div>
          <dl className="detalhes cartao">
            {recurso.detalhes(estado.dados).flatMap((i) => [
              <dt key={`t-${i.titulo}`}>{i.titulo}</dt>,
              <dd key={`v-${i.titulo}`}>{i.valor}</dd>,
            ])}
          </dl>
          {!autenticada && <p className="campo__ajuda">Entre para editar ou remover este registro.</p>}
        </>
      )}
      {remocao.dialogo}
    </div>
  )
}
