import { useCallback } from 'react'
import { mensagemDoErro, type ErroApi } from '../api/mensagens'
import { useAvisos } from '../layout/Avisos'
import { useSessao } from './ContextoSessao'

/**
 * Trata um erro de chamada ao catálogo: em 401 descarta o token e avisa que é preciso
 * entrar de novo. Devolve a mensagem para exibição.
 */
export function useTratarErro() {
  const { expirar, autenticada } = useSessao()
  const { avisar } = useAvisos()
  return useCallback(
    (erro: ErroApi): string => {
      const mensagem = mensagemDoErro(erro)
      if (erro.status === 401 && autenticada) {
        expirar()
        avisar('erro', 'Sua sessão expirou. Entre novamente para continuar.')
      }
      return mensagem
    },
    [expirar, autenticada, avisar],
  )
}
