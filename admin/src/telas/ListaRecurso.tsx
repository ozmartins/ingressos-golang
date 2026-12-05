import { Link, useSearchParams } from 'react-router-dom'
import { listar } from '../api/catalogo'
import { texto } from '../api/valores'
import { ErroCarga, Carregando, Vazio } from '../componentes/Estado'
import { Filtros } from '../componentes/Filtros'
import { Paginacao } from '../componentes/Paginacao'
import { Tabela } from '../componentes/Tabela'
import { useRemocao } from '../componentes/useRemocao'
import { useRemoto } from '../componentes/useRemoto'
import { useSessao } from '../sessao/ContextoSessao'
import { useConfigRecurso } from './RotaRecurso'

const TAMANHO_PADRAO = '20'

export function ListaRecurso() {
  const recurso = useConfigRecurso()
  const { ctx, autenticada } = useSessao()
  const [busca, setBusca] = useSearchParams()

  const consulta: Record<string, string> = { page: busca.get('page') ?? '1', page_size: TAMANHO_PADRAO }
  for (const f of recurso.filtros) {
    const v = busca.get(f.chave)
    if (v) consulta[f.chave] = v
  }

  const { estado, recarregar } = useRemoto(
    () => listar(ctx, recurso.controller, consulta),
    `${recurso.controller}?${busca.toString()}`,
  )
  const remocao = useRemocao(recurso, recarregar)

  function mudarFiltro(chave: string, valor: string) {
    const proxima = new URLSearchParams(busca)
    if (valor === '') proxima.delete(chave)
    else proxima.set(chave, valor)
    proxima.delete('page')
    setBusca(proxima)
  }

  function irParaPagina(pagina: number) {
    const proxima = new URLSearchParams(busca)
    if (pagina <= 1) proxima.delete('page')
    else proxima.set('page', String(pagina))
    setBusca(proxima)
  }

  const novo = autenticada && (
    <Link className="botao botao--primario" to={`${recurso.rota}/novo`}>
      {recurso.artigo === 'a' ? 'Nova' : 'Novo'} {recurso.rotuloSingular}
    </Link>
  )

  return (
    <div className="pagina">
      <div className="pagina__topo">
        <h1>{recurso.rotulo}</h1>
        <div className="pagina__acoes">{novo}</div>
      </div>
      {!autenticada && <p className="campo__ajuda">Entre para criar, editar ou remover registros.</p>}
      <Filtros recurso={recurso} valores={busca} onMudar={mudarFiltro} />

      {estado.fase === 'carregando' && <Carregando />}
      {estado.fase === 'erro' && <ErroCarga erro={estado.erro} onTentarDeNovo={recarregar} />}
      {estado.fase === 'ok' &&
        (estado.dados.itens.length === 0 ? (
          <Vazio texto={`Nenhum registro encontrado em ${recurso.rotulo.toLowerCase()}.`} acao={novo || undefined} />
        ) : (
          <>
            <Tabela
              recurso={recurso}
              itens={estado.dados.itens}
              acoes={
                autenticada
                  ? (item) => {
                      const id = texto(item, 'id')
                      if (id === undefined) return null
                      return (
                        <>
                          <Link className="botao botao--pequeno" to={`${recurso.rota}/${encodeURIComponent(id)}/editar`}>
                            Editar
                          </Link>{' '}
                          <button type="button" className="botao botao--pequeno botao--perigo" onClick={() => remocao.solicitar(item)}>
                            Remover
                          </button>
                        </>
                      )
                    }
                  : undefined
              }
            />
            <Paginacao info={estado.dados.pagina} onIr={irParaPagina} />
          </>
        ))}
      {remocao.dialogo}
    </div>
  )
}
