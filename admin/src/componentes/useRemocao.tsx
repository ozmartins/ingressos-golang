import { useState, type ReactNode } from 'react'
import { remover } from '../api/catalogo'
import type { ConfigRecurso } from '../api/recursos'
import { texto, type Registro } from '../api/valores'
import { useAvisos } from '../layout/Avisos'
import { useSessao } from '../sessao/ContextoSessao'
import { useTratarErro } from '../sessao/useTratarErro'
import { DialogoConfirmacao } from './DialogoConfirmacao'

/**
 * Fluxo de remoção com confirmação. `solicitar(registro)` abre o diálogo; só a confirmação
 * chama a API (uma vez, mesmo com cliques repetidos).
 */
export function useRemocao(recurso: ConfigRecurso, aoRemover: () => void): {
  solicitar: (registro: Registro) => void
  dialogo: ReactNode
} {
  const { ctx } = useSessao()
  const { avisar } = useAvisos()
  const tratarErro = useTratarErro()
  const [alvo, setAlvo] = useState<Registro | null>(null)
  const [ocupado, setOcupado] = useState(false)

  async function confirmar() {
    const id = alvo === null ? undefined : texto(alvo, 'id')
    if (alvo === null || id === undefined || ocupado) return
    setOcupado(true)
    const r = await remover(ctx, recurso.controller, id)
    setOcupado(false)
    setAlvo(null)
    if (r.ok) {
      avisar('sucesso', `${recurso.rotuloSingular[0].toUpperCase()}${recurso.rotuloSingular.slice(1)} removid${recurso.artigo}.`)
      aoRemover()
    } else {
      avisar('erro', tratarErro(r.erro))
    }
  }

  const dialogo =
    alvo === null ? null : (
      <DialogoConfirmacao
        titulo="Confirmar remoção"
        texto={`${recurso.descricaoRemocao(alvo)} Esta ação não pode ser desfeita.`}
        rotuloConfirmar="Remover"
        ocupado={ocupado}
        onConfirmar={() => void confirmar()}
        onCancelar={() => setAlvo(null)}
      />
    )
  return { solicitar: setAlvo, dialogo }
}
