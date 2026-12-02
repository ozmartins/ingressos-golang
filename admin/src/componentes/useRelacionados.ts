import { useEffect, useState } from 'react'
import { listar } from '../api/catalogo'
import { RELACIONADOS_DE_FILTRO, type OpcaoFiltro, type Recurso } from '../api/recursos'
import { RECURSOS } from '../api/recursos'
import { texto } from '../api/valores'
import { useSessao } from '../sessao/ContextoSessao'

export type EstadoOpcoes =
  | { fase: 'carregando' }
  | { fase: 'ok'; opcoes: OpcaoFiltro[] }
  | { fase: 'erro' }

const TAMANHO = '100'

/** Opções (id → rótulo) de um recurso relacionado, para selects de filtros e formulários. */
export function useRelacionados(recurso: Recurso): EstadoOpcoes {
  const { ctx } = useSessao()
  const [estado, setEstado] = useState<EstadoOpcoes>({ fase: 'carregando' })
  const { fetchFn, base } = ctx
  useEffect(() => {
    let ativo = true
    setEstado({ fase: 'carregando' })
    void listar({ fetchFn, base, token: null }, RECURSOS[recurso].controller, { page_size: TAMANHO }).then((r) => {
      if (!ativo) return
      if (!r.ok) return setEstado({ fase: 'erro' })
      const { rotuloItem } = RELACIONADOS_DE_FILTRO[recurso]
      setEstado({
        fase: 'ok',
        opcoes: r.dados.itens
          .filter((o) => texto(o, 'id') !== undefined)
          .map((o) => ({ valor: texto(o, 'id') as string, rotulo: rotuloItem(o) })),
      })
    })
    return () => {
      ativo = false
    }
  }, [recurso, fetchFn, base])
  return estado
}
