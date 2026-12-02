// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DialogoConfirmacao } from './DialogoConfirmacao'

function montar(extra: Partial<Parameters<typeof DialogoConfirmacao>[0]> = {}) {
  const onConfirmar = vi.fn()
  const onCancelar = vi.fn()
  render(
    <DialogoConfirmacao
      titulo="Confirmar remoção"
      texto="Remover o filme «Duna»?"
      rotuloConfirmar="Remover"
      onConfirmar={onConfirmar}
      onCancelar={onCancelar}
      {...extra}
    />,
  )
  return { onConfirmar, onCancelar }
}

describe('DialogoConfirmacao', () => {
  it('mostra o texto, abre modal e põe o foco em Cancelar', () => {
    montar()
    expect(screen.getByRole('dialog', { name: 'Confirmar remoção' })).toHaveTextContent('«Duna»')
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus()
  })

  it('Cancelar e Remover chamam os callbacks certos', async () => {
    const u = userEvent.setup()
    const { onConfirmar, onCancelar } = montar()
    await u.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onCancelar).toHaveBeenCalledOnce()
    expect(onConfirmar).not.toHaveBeenCalled()
    await u.click(screen.getByRole('button', { name: 'Remover' }))
    expect(onConfirmar).toHaveBeenCalledOnce()
  })

  it('Esc (evento cancel) cancela', () => {
    const { onCancelar } = montar()
    screen.getByRole('dialog').dispatchEvent(new Event('cancel', { cancelable: true }))
    expect(onCancelar).toHaveBeenCalledOnce()
  })

  it('ocupado desabilita os dois botões', () => {
    montar({ ocupado: true })
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Remover' })).toBeDisabled()
  })
})
