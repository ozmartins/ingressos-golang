// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import type { ConfigOidc } from '../api/oidc'
import { ExigeSessao } from './ExigeSessao'
import { ProvedorSessao } from './ContextoSessao'

const dados = new Map<string, string>()
const config: ConfigOidc = {
  urlKeycloak: 'http://kc',
  redirectUri: 'http://l/',
  armazem: {
    getItem: (k) => dados.get(k) ?? null,
    setItem: (k, v) => void dados.set(k, v),
    removeItem: (k) => void dados.delete(k),
  },
}

function montar(autenticada: boolean, redirecionar = vi.fn()) {
  render(
    <ProvedorSessao config={config} redirecionar={redirecionar} tokenInicial={autenticada ? 't' : null}>
      <MemoryRouter initialEntries={['/salas/novo?x=1']}>
        <ExigeSessao>
          <p>conteúdo protegido</p>
        </ExigeSessao>
      </MemoryRouter>
    </ProvedorSessao>,
  )
  return redirecionar
}

describe('ExigeSessao', () => {
  it('autenticada vê o conteúdo', () => {
    montar(true)
    expect(screen.getByText('conteúdo protegido')).toBeInTheDocument()
  })

  it('anônima vê o convite e Entrar guarda a rota atual', async () => {
    const u = userEvent.setup()
    const redirecionar = montar(false)
    expect(screen.queryByText('conteúdo protegido')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Entre para continuar' })).toBeInTheDocument()
    await u.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(redirecionar).toHaveBeenCalledOnce()
    expect(dados.get('oidc:retorno')).toBe('/salas/novo?x=1')
  })
})
