import { useCallback, useEffect, useRef, useState } from 'react'
import type { ErroApi } from '../api/mensagens'
import type { Resultado } from '../api/catalogo'

export type EstadoRemoto<T> =
  | { fase: 'carregando' }
  | { fase: 'ok'; dados: T }
  | { fase: 'erro'; erro: ErroApi }

/**
 * Carrega dados do catálogo. Refaz a carga quando `chave` muda ou `recarregar` é chamado,
 * e ignora respostas de cargas antigas (ou após desmontar).
 */
export function useRemoto<T>(carregar: () => Promise<Resultado<T>>, chave: string) {
  const [estado, setEstado] = useState<EstadoRemoto<T>>({ fase: 'carregando' })
  const [tentativa, setTentativa] = useState(0)
  const carregarRef = useRef(carregar)
  carregarRef.current = carregar

  useEffect(() => {
    let ativo = true
    setEstado({ fase: 'carregando' })
    carregarRef.current().then((r) => {
      if (!ativo) return
      setEstado(r.ok ? { fase: 'ok', dados: r.dados } : { fase: 'erro', erro: r.erro })
    })
    return () => {
      ativo = false
    }
  }, [chave, tentativa])

  const recarregar = useCallback(() => setTentativa((t) => t + 1), [])
  return { estado, recarregar }
}
