// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { ConfigOidc } from '../api/oidc'
import { ProvedorSessao, useSessao } from './ContextoSessao'

function Sonda() {
  const s = useSessao()
  return (
    <div>
      <span data-testid="estado">{s.autenticada ? `logada:${s.usuario}` : 'anonima'}</span>
      <button onClick={() => void s.entrar('/salas')}>entrar</button>
      <button onClick={() => s.definirToken('tok')}>definir</button>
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
  it('começa anônima, autentica ao definir o token e sai', async () => {
    const u = userEvent.setup()
    render(
      <ProvedorSessao config={config}>
        <Sonda />
      </ProvedorSessao>,
    )
    expect(screen.getByTestId('estado')).toHaveTextContent('anonima')
    await u.click(screen.getByText('definir'))
    expect(screen.getByTestId('estado')).toHaveTextContent('logada:Autenticado')
    await u.click(screen.getByText('sair'))
    expect(screen.getByTestId('estado')).toHaveTextContent('anonima')
  })

  it('expirar descarta o token', async () => {
    const u = userEvent.setup()
    render(
      <ProvedorSessao config={config}>
        <Sonda />
      </ProvedorSessao>,
    )
    await u.click(screen.getByText('definir'))
    await u.click(screen.getByText('expirar'))
    expect(screen.getByTestId('estado')).toHaveTextContent('anonima')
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
