// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { BASE_TESTE, fakeFetch, respostaJson } from '../api/fakes'
import { RECURSOS } from '../api/recursos'
import { ProvedorSessao } from '../sessao/ContextoSessao'
import { Filtros } from './Filtros'

function montar(recurso: keyof typeof RECURSOS, valores: string, onMudar = vi.fn(), fn = fakeFetch(() => respostaJson(200, { itens: [] })).fn) {
  render(
    <ProvedorSessao fetchFn={fn} base={BASE_TESTE}>
      <Filtros recurso={RECURSOS[recurso]} valores={new URLSearchParams(valores)} onMudar={onMudar} />
    </ProvedorSessao>,
  )
  return onMudar
}

describe('Filtros', () => {
  it('filmes: select de status dispara onMudar', async () => {
    const u = userEvent.setup()
    const onMudar = montar('filmes', '')
    await u.selectOptions(screen.getByLabelText('Status'), 'BREVE')
    expect(onMudar).toHaveBeenCalledWith('status', 'BREVE')
    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).not.toBeInTheDocument()
  })

  it('limpar filtros zera todos os ativos', async () => {
    const u = userEvent.setup()
    const onMudar = montar('cinemas', 'ativo=true')
    await u.click(screen.getByRole('button', { name: 'Limpar filtros' }))
    expect(onMudar).toHaveBeenCalledWith('ativo', '')
  })

  it('salas: filtro de cinema é populado pela listagem de cinemas', async () => {
    const fn = fakeFetch(() => respostaJson(200, { itens: [{ id: 'c1', nome: 'Cine UFSC' }] })).fn
    const u = userEvent.setup()
    const onMudar = montar('salas', '', vi.fn(), fn)
    const cinema = screen.getByLabelText('Cinema')
    await waitFor(() => expect(cinema).toBeEnabled())
    await u.click(cinema)
    await u.click(await screen.findByRole('option', { name: 'Cine UFSC' }))
    expect(onMudar).toHaveBeenCalledWith('cinema_id', 'c1')
  })

  it('sessões: tem filtro de data', () => {
    montar('sessoes', 'data=2026-12-01')
    expect(screen.getByLabelText('Data')).toHaveValue('2026-12-01')
  })
})
