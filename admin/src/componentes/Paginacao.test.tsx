// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Paginacao } from './Paginacao'

describe('Paginacao', () => {
  it('mostra posição e total e desabilita Anterior na primeira página', async () => {
    const u = userEvent.setup()
    const ir = vi.fn()
    render(<Paginacao info={{ pagina: 1, tamanho: 20, total: 41, temProxima: true }} onIr={ir} />)
    expect(screen.getByText('Página 1 de 3 · 41 registros')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled()
    await u.click(screen.getByRole('button', { name: 'Próxima' }))
    expect(ir).toHaveBeenCalledWith(2)
  })

  it('desabilita Próxima na última página e usa singular', async () => {
    const u = userEvent.setup()
    const ir = vi.fn()
    render(<Paginacao info={{ pagina: 2, tamanho: 20, total: 21, temProxima: false }} onIr={ir} />)
    expect(screen.getByRole('button', { name: 'Próxima' })).toBeDisabled()
    await u.click(screen.getByRole('button', { name: 'Anterior' }))
    expect(ir).toHaveBeenCalledWith(1)
  })

  it('1 registro no singular', () => {
    render(<Paginacao info={{ pagina: 1, tamanho: 20, total: 1, temProxima: false }} onIr={() => {}} />)
    expect(screen.getByText('Página 1 de 1 · 1 registro')).toBeInTheDocument()
  })
})
