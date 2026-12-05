// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { ProvedorSessao, useSessao } from '../sessao/ContextoSessao'
import { Layout } from './Layout'

function Autentica() {
  const { definirToken } = useSessao()
  return <button onClick={() => definirToken('tok')}>simular-login</button>
}

function montar(rota = '/filmes', redirecionar = vi.fn()) {
  render(
    <ProvedorSessao redirecionar={redirecionar} config={{ urlKeycloak: 'http://kc', redirectUri: 'http://l/', armazem: window.sessionStorage }}>
      <MemoryRouter initialEntries={[rota]}>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/filmes" element={<Autentica />} />
            <Route path="/salas" element={<p>tela salas</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </ProvedorSessao>,
  )
  return redirecionar
}

describe('Layout', () => {
  it('mostra menu com os recursos, destaca o item atual e não tem visual de terminal', () => {
    montar()
    const menu = screen.getByRole('navigation', { name: 'Navegação principal' })
    for (const nome of ['Filmes', 'Cinemas', 'Salas', 'Sessões', 'Estado do serviço']) {
      expect(menu).toHaveTextContent(nome)
    }
    expect(screen.getByRole('link', { name: 'Filmes' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Salas' })).not.toHaveAttribute('aria-current')
    expect(document.body.textContent).not.toMatch(/terminal|\$ /i)
  })

  it('anônima: cabeçalho oferece Entrar; autenticada: mostra usuário e Sair', async () => {
    const u = userEvent.setup()
    const redirecionar = montar()
    expect(screen.getByText('Visitante')).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(redirecionar).toHaveBeenCalledOnce()

    await u.click(screen.getByText('simular-login'))
    expect(screen.getByText('Autenticado')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Entrar' })).not.toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Sair' }))
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeInTheDocument()
    expect(redirecionar).toHaveBeenCalledTimes(2)
    expect(String(redirecionar.mock.calls[1][0])).toContain('/protocol/openid-connect/logout')
  })

  it('o botão de menu alterna aria-expanded e navegar fecha o menu', async () => {
    const u = userEvent.setup()
    montar()
    const botao = screen.getByRole('button', { name: 'Abrir menu' })
    expect(botao).toHaveAttribute('aria-expanded', 'false')
    await u.click(botao)
    expect(botao).toHaveAttribute('aria-expanded', 'true')
    await u.click(screen.getByRole('link', { name: 'Salas' }))
    expect(screen.getByText('tela salas')).toBeInTheDocument()
    expect(botao).toHaveAttribute('aria-expanded', 'false')
  })
})
