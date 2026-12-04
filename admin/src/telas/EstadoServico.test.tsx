// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { BASE_TESTE, fetchQueFalha, respostaJson } from '../api/fakes'
import { ProvedorSessao } from '../sessao/ContextoSessao'
import { fetchRoteado } from '../testes/montar'
import { EstadoServico } from './EstadoServico'

function montar(fn: typeof fetch) {
  render(
    <ProvedorSessao fetchFn={fn} base={BASE_TESTE}>
      <EstadoServico />
    </ProvedorSessao>,
  )
}

describe('EstadoServico', () => {
  it('saudável: indicador, dependências e hora da consulta', async () => {
    const { fn, chamadas } = fetchRoteado(() => respostaJson(200, { status: 'ok', dependencias: { postgres: 'ok', redis: 'ok' } }))
    montar(fn)
    expect(await screen.findByText('● Saudável')).toBeInTheDocument()
    expect(screen.getByText('postgres')).toBeInTheDocument()
    expect(await screen.findByText(/Consultado em/)).toBeInTheDocument()
    expect(chamadas[0].url).toBe('/catalogo/health')
  })

  it('dependência fora do ar deixa o serviço degradado', async () => {
    const { fn } = fetchRoteado(() => respostaJson(200, { status: 'ok', dependencias: { postgres: 'indisponivel' } }))
    montar(fn)
    expect(await screen.findByText('● Degradado')).toBeInTheDocument()
  })

  it('503 mostra indisponível sem travar a tela e Atualizar refaz a consulta', async () => {
    const u = userEvent.setup()
    let ok = false
    const { fn, chamadas } = fetchRoteado(() => (ok ? respostaJson(200, { status: 'ok' }) : respostaJson(503, { title: 'Serviço indisponível' })))
    montar(fn)
    expect(await screen.findByText('● Indisponível')).toBeInTheDocument()
    ok = true
    await u.click(screen.getByRole('button', { name: 'Atualizar' }))
    expect(await screen.findByText('● Saudável')).toBeInTheDocument()
    expect(chamadas).toHaveLength(2)
  })

  it('falha de rede também vira indisponível', async () => {
    montar(fetchQueFalha())
    expect(await screen.findByText('● Indisponível')).toBeInTheDocument()
  })
})
