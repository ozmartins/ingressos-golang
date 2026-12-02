// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Resultado } from '../api/catalogo'
import { Carregando, ErroCarga, Vazio } from './Estado'
import { useRemoto } from './useRemoto'

const erro = { status: 503, titulo: 'Serviço indisponível', porCampo: {}, geral: [] }

describe('componentes de estado', () => {
  it('Carregando, Vazio e ErroCarga renderizam com os papéis certos', async () => {
    const u = userEvent.setup()
    const novamente = vi.fn()
    render(
      <>
        <Carregando />
        <Vazio texto="Nenhum registro" />
        <ErroCarga erro={erro} onTentarDeNovo={novamente} />
      </>,
    )
    expect(screen.getByRole('status')).toHaveTextContent('Carregando')
    expect(screen.getByText('Nenhum registro')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Serviço indisponível')
    await u.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(novamente).toHaveBeenCalledOnce()
  })
})

function Sonda({ f }: { f: () => Promise<Resultado<string>> }) {
  const { estado, recarregar } = useRemoto(f, 'k')
  return (
    <div>
      <span data-testid="fase">{estado.fase}</span>
      {estado.fase === 'ok' && <span>{estado.dados}</span>}
      <button onClick={recarregar}>de novo</button>
    </div>
  )
}

describe('useRemoto', () => {
  it('passa de carregando a erro e, ao recarregar, a ok', async () => {
    const u = userEvent.setup()
    const f = vi
      .fn<() => Promise<Resultado<string>>>()
      .mockResolvedValueOnce({ ok: false, erro })
      .mockResolvedValueOnce({ ok: true, dados: 'pronto' })
    render(<Sonda f={f} />)
    expect(screen.getByTestId('fase')).toHaveTextContent('carregando')
    await waitFor(() => expect(screen.getByTestId('fase')).toHaveTextContent('erro'))
    await u.click(screen.getByText('de novo'))
    await waitFor(() => expect(screen.getByText('pronto')).toBeInTheDocument())
    expect(f).toHaveBeenCalledTimes(2)
  })
})
