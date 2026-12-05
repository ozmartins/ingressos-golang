import { useCallback, useEffect, useRef, useState } from 'react'
import { listar, obter } from '../api/catalogo'
import { RECURSOS, type OpcaoFiltro, type Relacionado } from '../api/recursos'
import { texto } from '../api/valores'
import { useSessao } from '../sessao/ContextoSessao'

/** Itens pedidos por página; a lista busca a próxima ao chegar perto do fim. */
export const TAMANHO_PAGINA = 100

export type EstadoOpcoes =
  | { fase: 'carregando' }
  | { fase: 'ok'; opcoes: OpcaoFiltro[]; temMais: boolean; carregandoMais: boolean }
  | { fase: 'erro' }

export interface ListaRelacionados {
  estado: EstadoOpcoes
  /** Pede a próxima página, se houver e se nenhuma estiver a caminho. */
  carregarMais: () => void
}

/**
 * Opções (id → rótulo) de um recurso relacionado, carregadas em páginas de
 * {@link TAMANHO_PAGINA} conforme a lista rola. `filtro` vai na consulta (ex.:
 * `cinema_id` para as salas de um cinema); `null` deixa a lista vazia, sem buscar.
 */
export function useRelacionados(relacionado: Relacionado, filtro: Record<string, string> | null = {}): ListaRelacionados {
  const { ctx } = useSessao()
  const { fetchFn, base } = ctx
  const { recurso } = relacionado
  // Em ref: um `rotuloItem` recriado a cada render não deve recomeçar a lista.
  const rotuloItem = useRef(relacionado.rotuloItem)
  rotuloItem.current = relacionado.rotuloItem
  const chaveFiltro = filtro === null ? null : JSON.stringify(filtro)
  const [estado, setEstado] = useState<EstadoOpcoes>({ fase: 'carregando' })
  const proxima = useRef(1)
  const emVoo = useRef(false)
  const geracao = useRef(0)

  const buscar = useCallback(
    (pagina: number, gen: number) => {
      if (chaveFiltro === null) return
      emVoo.current = true
      const consulta = { ...(JSON.parse(chaveFiltro) as Record<string, string>), page: String(pagina), page_size: String(TAMANHO_PAGINA) }
      void listar({ fetchFn, base, token: null }, RECURSOS[recurso].controller, consulta).then((r) => {
        if (gen !== geracao.current) return
        emVoo.current = false
        if (!r.ok) {
          // Falha na primeira página: o campo cai para texto. Nas seguintes, só para de carregar.
          setEstado((e) => (e.fase === 'ok' ? { ...e, temMais: false, carregandoMais: false } : { fase: 'erro' }))
          return
        }
        const novas = r.dados.itens
          .filter((o) => texto(o, 'id') !== undefined)
          .map((o) => ({ valor: texto(o, 'id') as string, rotulo: rotuloItem.current(o) }))
        proxima.current = pagina + 1
        setEstado((e) => {
          const antes = e.fase === 'ok' && pagina > 1 ? e.opcoes : []
          const vistos = new Set(antes.map((o) => o.valor))
          return {
            fase: 'ok',
            opcoes: [...antes, ...novas.filter((o) => !vistos.has(o.valor))],
            temMais: r.dados.pagina.temProxima,
            carregandoMais: false,
          }
        })
      })
    },
    [chaveFiltro, fetchFn, base, recurso],
  )

  useEffect(() => {
    const gen = ++geracao.current
    proxima.current = 1
    emVoo.current = false
    if (chaveFiltro === null) {
      setEstado({ fase: 'ok', opcoes: [], temMais: false, carregandoMais: false })
      return
    }
    setEstado({ fase: 'carregando' })
    buscar(1, gen)
  }, [buscar, chaveFiltro])

  const carregarMais = useCallback(() => {
    if (emVoo.current || estado.fase !== 'ok' || !estado.temMais) return
    setEstado({ ...estado, carregandoMais: true })
    buscar(proxima.current, geracao.current)
  }, [buscar, estado])

  return { estado, carregarMais }
}

/**
 * Rótulo do valor escolhido quando ele ainda não está entre as páginas
 * carregadas (ex.: edição de uma sessão cujo filme fica na página 3).
 */
export function useRotuloDoValor(relacionado: Relacionado, valor: string, conhecido: string | undefined): string | undefined {
  const { ctx } = useSessao()
  const { fetchFn, base } = ctx
  const { recurso } = relacionado
  const rotuloItem = useRef(relacionado.rotuloItem)
  rotuloItem.current = relacionado.rotuloItem
  const [lido, setLido] = useState<{ valor: string; rotulo: string } | null>(null)
  const precisa = valor !== '' && conhecido === undefined && lido?.valor !== valor

  useEffect(() => {
    if (!precisa) return
    let ativo = true
    void obter({ fetchFn, base, token: null }, RECURSOS[recurso].controller, valor).then((r) => {
      if (ativo && r.ok) setLido({ valor, rotulo: rotuloItem.current(r.dados) })
    })
    return () => {
      ativo = false
    }
  }, [precisa, fetchFn, base, recurso, valor])

  if (conhecido !== undefined) return conhecido
  return lido?.valor === valor ? lido.rotulo : undefined
}
