// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { respostaJson } from '../api/fakes'
import type { Armazem, ConfigOidc } from '../api/oidc'
import { ProvedorAvisos } from '../layout/Avisos'
import { fetchRoteado } from '../testes/montar'
import { ProvedorSessao, useSessao } from './ContextoSessao'
import { RetornoLogin } from './RetornoLogin'

function Estado() {
  const { autenticada } = useSessao()
  return <span data-testid="estado">{autenticada ? 'logada' : 'anonima'}</span>
}

function montar(search: string, guardado: Record<string, string>, fn: typeof fetch) {
  const dados = new Map(Object.entries(guardado))
  const armazem: Armazem = {
    getItem: (k) => dados.get(k) ?? null,
    setItem: (k, v) => void dados.set(k, v),
    removeItem: (k) => void dados.delete(k),
  }
  const config: ConfigOidc = { urlKeycloak: 'http://kc', redirectUri: 'http://l/', armazem }
  render(
    <ProvedorSessao fetchFn={fn} config={config}>
      <ProvedorAvisos>
        <MemoryRouter initialEntries={[`/${search}`]}>
          <Estado />
          <Routes>
            <Route path="/" element={<RetornoLogin />} />
            <Route path="/filmes" element={<p>início</p>} />
            <Route path="/salas/novo" element={<p>nova sala</p>} />
          </Routes>
        </MemoryRouter>
      </ProvedorAvisos>
    </ProvedorSessao>,
  )
}

describe('RetornoLogin', () => {
  it('sem retorno do Keycloak vai para o início', async () => {
    montar('', {}, fetchRoteado(() => respostaJson(200, {})).fn)
    expect(await screen.findByText('início')).toBeInTheDocument()
  })

  it('conclui o login, autentica e volta à rota guardada, uma única troca de code', async () => {
    const { fn, chamadas } = fetchRoteado(() => respostaJson(200, { access_token: 'tok' }))
    montar('?code=abc&state=s1', { 'oidc:estado': 's1', 'oidc:verificador': 'v', 'oidc:retorno': '/salas/novo' }, fn)
    expect(await screen.findByText('nova sala')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('estado')).toHaveTextContent('logada'))
    expect(chamadas).toHaveLength(1)
    expect(await screen.findByText(/Autenticado/)).toBeInTheDocument()
  })

  it('estado inválido avisa o erro, continua anônima e volta ao início', async () => {
    const { fn, chamadas } = fetchRoteado(() => respostaJson(200, { access_token: 'tok' }))
    montar('?code=abc&state=forjado', { 'oidc:estado': 's1', 'oidc:verificador': 'v' }, fn)
    expect(await screen.findByRole('alert')).toHaveTextContent('estado inválido')
    await waitFor(() => expect(screen.getByTestId('estado')).toHaveTextContent('anonima'))
    expect(chamadas).toHaveLength(0)
    expect(await screen.findByText('início')).toBeInTheDocument()
  })

  it('login negado pelo usuário avisa e não autentica', async () => {
    montar('?error=access_denied&state=s1', { 'oidc:estado': 's1', 'oidc:verificador': 'v' }, fetchRoteado(() => respostaJson(200, {})).fn)
    expect(await screen.findByRole('alert')).toHaveTextContent('access_denied')
    expect(screen.getByTestId('estado')).toHaveTextContent('anonima')
  })
})
