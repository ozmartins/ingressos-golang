import { useEffect, useRef, useState } from 'react'
import { buscarCinema, buscarFilme, buscarSala, buscarSessao, CinemaNaoEncontrado, FilmeNaoEncontrado } from '../api/catalogo'
import { NaoAutenticado } from '../api/http'
import { listarMeusIngressos } from '../api/notificacao'
import type { Ingresso } from '../api/tipos'
import { formatarDiaDe, formatarHora } from '../dominio/formatar'
import { montarIngressos, type IngressoPdf } from '../dominio/ingressoPdf'
import { limparSessao, type Sessao } from '../dominio/keycloak'
import {
  dadosPdf,
  detalharIngressos,
  filtrarIngressos,
  ordenarIngressos,
  ROTULO_STATUS_INGRESSO,
  type ConsultasCatalogo,
  type FiltroIngressos,
  type IngressoDetalhado,
} from '../dominio/meusIngressos'
import { irParaLogin, useGuardaLogin } from '../hooks/useGuardaLogin'
import { useRecurso } from '../hooks/useRecurso'
import { interceptarClique, navegar } from '../hooks/useRota'
import { baixarIngressoPdf } from '../infra/gerarPdf'

const nuloSe =
  <T,>(tipo: new () => Error, f: (id: string) => Promise<T>) =>
  (id: string): Promise<T | null> =>
    f(id).catch((erro: unknown) => {
      if (erro instanceof tipo) return null
      throw erro
    })

export interface CarregadoresMeusIngressos {
  listar: (token: string) => Promise<Ingresso[]>
  catalogo: ConsultasCatalogo
  irParaLogin: (retorno: string) => void
  agora: () => number
  /** Gera e baixa o PDF do ingresso. */
  gerarPdf: (ingresso: IngressoPdf) => Promise<void>
}

const PADRAO: CarregadoresMeusIngressos = {
  listar: (token) => listarMeusIngressos(token),
  catalogo: {
    sessao: buscarSessao,
    filme: nuloSe(FilmeNaoEncontrado, buscarFilme),
    sala: buscarSala,
    cinema: nuloSe(CinemaNaoEncontrado, buscarCinema),
  },
  irParaLogin,
  agora: Date.now,
  gerarPdf: baixarIngressoPdf,
}

const FILTROS: { valor: FiltroIngressos; rotulo: string }[] = [
  { valor: 'TODOS', rotulo: 'Todos' },
  { valor: 'VALIDO', rotulo: 'Válidos' },
  { valor: 'UTILIZADO', rotulo: 'Utilizados' },
  { valor: 'CANCELADO', rotulo: 'Cancelados' },
]

interface Props {
  /** Sessão de login; `null` redireciona ao login. */
  sessao: Sessao | null
  carregadores?: Partial<CarregadoresMeusIngressos>
}

/** Ingressos da pessoa logada, com filme, cinema, sala, horário e assentos resolvidos no catálogo. */
export function PaginaMeusIngressos({ sessao, carregadores }: Props) {
  const c = { ...PADRAO, ...carregadores }
  const exigeLogin = useGuardaLogin(sessao, c.irParaLogin)
  if (exigeLogin || sessao === null) {
    return (
      <div className="pagina">
        <p className="estado" role="status">
          Redirecionando para o login…
        </p>
      </div>
    )
  }
  return <ListaAutenticada token={sessao.accessToken} c={c} />
}

function ListaAutenticada({ token, c }: { token: string; c: CarregadoresMeusIngressos }) {
  const dados = useRecurso(async () => detalharIngressos(await c.listar(token), c.catalogo), token)
  const [filtro, setFiltro] = useState<FiltroIngressos>('TODOS')
  const ordenados = dados.dado ? ordenarIngressos(dados.dado, c.agora()) : []
  const visiveis = filtrarIngressos(ordenados, filtro)

  // Token recusado: entrar de novo e voltar a esta página.
  const naoAutenticado = dados.estado === 'erro' && dados.erro instanceof NaoAutenticado
  const irRef = useRef(c.irParaLogin)
  useEffect(() => {
    irRef.current = c.irParaLogin
  })
  useEffect(() => {
    if (!naoAutenticado) return
    limparSessao()
    irRef.current(window.location.pathname + window.location.search)
  }, [naoAutenticado])

  return (
    <div className="pagina pagina-meus-ingressos">
      <h1>Meus ingressos</h1>
      {dados.estado === 'carregando' || naoAutenticado ? (
        <p className="estado" role="status">
          Carregando ingressos…
        </p>
      ) : dados.estado === 'erro' ? (
        <div className="estado estado-erro" role="alert">
          <p>Não foi possível carregar seus ingressos.</p>
          <button type="button" onClick={dados.recarregar}>
            Tentar novamente
          </button>
        </div>
      ) : ordenados.length === 0 ? (
        <div className="estado">
          <p>Você ainda não tem ingressos.</p>
          <p>
            <a href="/" onClick={(e) => interceptarClique(e, () => navegar('/'))}>
              Ver filmes em cartaz
            </a>
          </p>
        </div>
      ) : (
        <>
          <div className="filtro-ingressos" role="group" aria-label="Filtrar por situação">
            {FILTROS.map((f) => (
              <button
                key={f.valor}
                type="button"
                className={filtro === f.valor ? 'botao' : 'botao botao-secundario'}
                aria-pressed={filtro === f.valor}
                onClick={() => setFiltro(f.valor)}
              >
                {f.rotulo}
              </button>
            ))}
          </div>
          {visiveis.length === 0 ? (
            <p className="estado">Nenhum ingresso nesta situação.</p>
          ) : (
            <ul className="lista-ingressos">
              {visiveis.map((i) => (
                <li key={i.ingresso.ingresso_id}>
                  <CartaoIngresso item={i} gerarPdf={c.gerarPdf} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}

function CartaoIngresso({ item, gerarPdf }: { item: IngressoDetalhado; gerarPdf: (i: IngressoPdf) => Promise<void> }) {
  const { ingresso, sessao, poltronas } = item
  const dados = dadosPdf(item)
  const [pdf, setPdf] = useState<'ocioso' | 'gerando' | 'erro'>('ocioso')

  async function baixar() {
    if (!dados || pdf === 'gerando') return
    setPdf('gerando')
    try {
      await gerarPdf(montarIngressos(dados, ingresso.codigo_qr))
      setPdf('ocioso')
    } catch {
      setPdf('erro')
    }
  }

  const titulo = sessao?.filmeTitulo ?? 'Ingresso'
  const inicio = sessao ? new Date(sessao.inicio) : null
  return (
    <article className={`cartao-ingresso cartao-ingresso-${ingresso.status.toLowerCase()}`} aria-label={titulo}>
      {sessao?.posterUrl ? (
        <img className="resumo-poster" src={sessao.posterUrl} alt={`Pôster de ${sessao.filmeTitulo}`} />
      ) : (
        <div className="resumo-poster programacao-imagem-vazia" aria-hidden="true">
          🎬
        </div>
      )}
      <div className="cartao-ingresso-corpo">
        <h2>
          {titulo}
          {sessao?.classificacao ? <span className="cartao-meta"> · {sessao.classificacao}</span> : null}
        </h2>
        <p>
          <span className={`selo selo-ingresso-${ingresso.status.toLowerCase()}`}>{ROTULO_STATUS_INGRESSO[ingresso.status]}</span>
        </p>
        {sessao && inicio ? (
          <p className="cartao-meta">
            {sessao.cinemaNome} · Sala {sessao.sala} · {formatarDiaDe(inicio)} {formatarHora(inicio)}
          </p>
        ) : (
          <p className="cartao-meta">Detalhes da sessão indisponíveis.</p>
        )}
        {poltronas.length > 0 ? <p>Assentos: {poltronas.join(', ')}</p> : null}
        {ingresso.status === 'VALIDO' ? (
          <details>
            <summary>Código para a portaria</summary>
            <code className="codigo-ingresso">{ingresso.codigo_qr}</code>
          </details>
        ) : null}
        {dados ? (
          <p>
            <button type="button" className="botao botao-secundario" onClick={() => void baixar()} disabled={pdf === 'gerando'} aria-busy={pdf === 'gerando'}>
              {pdf === 'gerando' ? 'Gerando PDF…' : 'Baixar ingresso (PDF)'}
            </button>
          </p>
        ) : null}
        {pdf === 'erro' ? (
          <p className="estado-erro" role="alert">
            Não foi possível gerar o PDF. Tente novamente.
          </p>
        ) : null}
        <p className="cartao-meta">Emitido em {formatarDiaDe(new Date(ingresso.criado_em))} {formatarHora(new Date(ingresso.criado_em))}</p>
      </div>
    </article>
  )
}
