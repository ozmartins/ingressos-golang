// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { FILEIRA_VAZIA, type FileiraForm } from '../api/formulario'
import { EditorFileiras } from './EditorFileiras'

function Hospedeiro({ inicial }: { inicial: FileiraForm[] }) {
  const [linhas, setLinhas] = useState(inicial)
  return (
    <>
      <EditorFileiras linhas={linhas} onMudar={setLinhas} />
      <output data-testid="json">{JSON.stringify(linhas)}</output>
    </>
  )
}

describe('EditorFileiras', () => {
  it('adiciona, edita e remove linhas', async () => {
    const u = userEvent.setup()
    render(<Hospedeiro inicial={[{ ...FILEIRA_VAZIA }]} />)
    await u.type(screen.getByLabelText('Letra da fileira 1'), 'A')
    await u.type(screen.getByLabelText('Assentos da fileira 1'), '10')
    await u.click(screen.getByRole('button', { name: 'Adicionar fileira' }))
    await u.selectOptions(screen.getByLabelText('Tipo dos assentos da fileira 2'), 'PCD')
    expect(JSON.parse(screen.getByTestId('json').textContent!)).toEqual([
      { fileira: 'A', assentos: '10', tipo: 'NORMAL' },
      { fileira: '', assentos: '', tipo: 'PCD' },
    ])
    await u.click(screen.getByRole('button', { name: 'Remover fileira 2' }))
    expect(screen.queryByLabelText('Letra da fileira 2')).not.toBeInTheDocument()
  })

  it('não deixa remover a última linha', () => {
    render(<Hospedeiro inicial={[{ ...FILEIRA_VAZIA }]} />)
    expect(screen.getByRole('button', { name: 'Remover fileira 1' })).toBeDisabled()
  })

  it('mostra o erro anunciado', () => {
    render(<EditorFileiras linhas={[{ ...FILEIRA_VAZIA }]} erro="informe ao menos uma fileira" onMudar={() => {}} />)
    expect(screen.getByRole('alert')).toHaveTextContent('informe ao menos uma fileira')
  })
})
