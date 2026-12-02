import { useEffect, useRef } from 'react'

interface Props {
  titulo: string
  texto: string
  rotuloConfirmar: string
  ocupado?: boolean
  onConfirmar: () => void
  onCancelar: () => void
}

/** Diálogo modal de confirmação (`<dialog>` nativo): foco inicial em Cancelar, Esc cancela. */
export function DialogoConfirmacao({ titulo, texto, rotuloConfirmar, ocupado = false, onConfirmar, onCancelar }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const cancelar = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const d = ref.current
    if (d === null) return
    if (!d.hasAttribute('open')) d.showModal()
    cancelar.current?.focus()
    return () => {
      if (d.hasAttribute('open')) d.close()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      className="dialogo"
      aria-labelledby="dialogo-titulo"
      aria-describedby="dialogo-texto"
      onCancel={(e) => {
        e.preventDefault()
        if (!ocupado) onCancelar()
      }}
    >
      <h2 id="dialogo-titulo">{titulo}</h2>
      <p id="dialogo-texto" className="dialogo__texto">
        {texto}
      </p>
      <div className="dialogo__acoes">
        <button ref={cancelar} type="button" className="botao" onClick={onCancelar} disabled={ocupado}>
          Cancelar
        </button>
        <button type="button" className="botao botao--perigo" onClick={onConfirmar} disabled={ocupado}>
          {rotuloConfirmar}
        </button>
      </div>
    </dialog>
  )
}
