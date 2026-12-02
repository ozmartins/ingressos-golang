// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ProvedorAvisos, useAvisos } from './Avisos'

function Disparo() {
  const { avisar } = useAvisos()
  return (
    <>
      <button onClick={() => avisar('sucesso', 'Salvo')}>ok</button>
      <button onClick={() => avisar('erro', 'Falhou')}>erro</button>
    </>
  )
}

afterEach(() => vi.useRealTimers())

describe('Avisos', () => {
  it('sucesso usa role=status e some sozinho', () => {
    vi.useFakeTimers()
    render(
      <ProvedorAvisos>
        <Disparo />
      </ProvedorAvisos>,
    )
    act(() => screen.getByText('ok').click())
    expect(screen.getByRole('status')).toHaveTextContent('Salvo')
    act(() => void vi.advanceTimersByTime(5100))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('erro usa role=alert e fica até ser dispensado', async () => {
    const u = userEvent.setup()
    render(
      <ProvedorAvisos>
        <Disparo />
      </ProvedorAvisos>,
    )
    await u.click(screen.getByText('erro'))
    expect(screen.getByRole('alert')).toHaveTextContent('Falhou')
    await u.click(screen.getByRole('button', { name: 'Dispensar aviso' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
