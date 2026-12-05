// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { ConfigOidc } from '../api/oidc'
import { CHAVE_SESSAO, ProvedorSessao, useSessao } from './ContextoSessao'

function Sonda() {
  const s = useSessao()
  return (
    <div>
      <span data-testid="estado">{s.autenticada ? `logada:${s.usuario}` : 'anonima'}</span>
      <button onClick={() => void s.entrar('/salas')}>entrar</button>
      <button onClick={() => s.definirToken('tok', 'idt')}>definir</button>
      <button onClick={s.sair}>sair</button>
      <button onClick={s.expirar}>expirar</button>
    </div>
  )
}

const armazem = new Map<string, string>()
const config: ConfigOidc = {
  urlKeycloak: 'http://keycloak:8081',
  redirectUri: 'http://localhost/',
  armazem: {
    getItem: (k) => armazem.get(k) ?? null,
    setItem: (k, v) => void armazem.set(k, v),
    removeItem: (k) => void armazem.delete(k),
  },
}

describe('ProvedorSessao', () => {
  it('começa anônima, autentica ao definir o token e sai também do Keycloak', async () => {
    const u = userEvent.setup()
    const redirecionar = vi.fn()
    render(
      <ProvedorSessao config={config} redirecionar={redirecionar}>
        <Sonda />
      </ProvedorSessao>,
    )
    expect(screen.getByTestId('estado')).toHaveTextContent('anonima')
    await u.click(screen.getByText('definir'))
    expect(screen.getByTestId('estado')).toHaveTextContent('logada:Autenticado')
    await u.click(screen.getByText('sair'))
    expect(screen.getByTestId('estado')).toHaveTextContent('anonima')
    expect(redirecionar).toHaveBeenCalledOnce()
    const url = new URL(String(redirecionar.mock.calls[0][0]))
    expect(url.pathname).toBe('/realms/cinema/protocol/openid-connect/logout')
    expect(url.searchParams.get('id_token_hint')).toBe('idt')
    expect(url.searchParams.get('post_logout_redirect_uri')).toBe('http://localhost/')
  })

  it('guarda a sessão no armazém da aba: sobrevive a remontar (F5) e some ao expirar', async () => {
    const u = userEvent.setup()
    armazem.clear()
    const { unmount } = render(
      <ProvedorSessao config={config} redirecionar={vi.fn()}>
        <Sonda />
      </ProvedorSessao>,
    )
    await u.click(screen.getByText('definir'))
    unmount()

    const redirecionar = vi.fn()
    render(
      <ProvedorSessao config={config} redirecionar={redirecionar}>
        <Sonda />
      </ProvedorSessao>,
    )
    expect(screen.getByTestId('estado')).toHaveTextContent('logada:Autenticado')
    await u.click(screen.getByText('sair'))
    expect(new URL(String(redirecionar.mock.calls[0][0])).searchParams.get('id_token_hint')).toBe('idt')
    expect(armazem.has(CHAVE_SESSAO)).toBe(false)
  })

  it('ignora sessão guardada corrompida', () => {
    armazem.set(CHAVE_SESSAO, '{não é json')
    render(
      <ProvedorSessao config={config}>
        <Sonda />
      </ProvedorSessao>,
    )
    expect(screen.getByTestId('estado')).toHaveTextContent('anonima')
    armazem.clear()
  })

  it('expirar descarta o token sem sair do Keycloak', async () => {
    const u = userEvent.setup()
    const redirecionar = vi.fn()
    render(
      <ProvedorSessao config={config} redirecionar={redirecionar}>
        <Sonda />
      </ProvedorSessao>,
    )
    await u.click(screen.getByText('definir'))
    await u.click(screen.getByText('expirar'))
    expect(screen.getByTestId('estado')).toHaveTextContent('anonima')
    expect(redirecionar).not.toHaveBeenCalled()
  })

  it('entrar redireciona ao Keycloak e guarda a rota de retorno', async () => {
    const redirecionar = vi.fn()
    render(
      <ProvedorSessao config={config} redirecionar={redirecionar}>
        <Sonda />
      </ProvedorSessao>,
    )
    await userEvent.setup().click(screen.getByText('entrar'))
    await waitFor(() => expect(redirecionar).toHaveBeenCalledOnce())
    expect(String(redirecionar.mock.calls[0][0])).toContain('/realms/cinema/protocol/openid-connect/auth')
    expect(armazem.get('oidc:retorno')).toBe('/salas')
  })
})
