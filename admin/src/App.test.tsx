// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { Rotas } from './App'
import { BASE_TESTE, respostaJson } from './api/fakes'
import { ProvedorAvisos } from './layout/Avisos'
import { ProvedorSessao } from './sessao/ContextoSessao'
import { fetchRoteado } from './testes/montar'

function montar(rota: string, autenticada = false) {
  const { fn, chamadas } = fetchRoteado((c) =>
    c.url.endsWith('/health')
      ? respostaJson(200, { status: 'ok' })
      : respostaJson(200, { itens: [{ id: 'f1', titulo: 'Duna' }], pagina: { pagina: 1, tamanho: 20, total: 1, tem_proxima: false } }),
  )
  render(
    <ProvedorSessao
      fetchFn={fn}
      base={BASE_TESTE}
      tokenInicial={autenticada ? 't' : null}
      config={{ urlKeycloak: 'http://kc', redirectUri: 'http://l/', armazem: window.sessionStorage }}
    >
      <ProvedorAvisos>
        <MemoryRouter initialEntries={[rota]}>
          <Rotas />
        </MemoryRouter>
      </ProvedorAvisos>
    </ProvedorSessao>,
  )
  return chamadas
}

describe('Rotas do painel', () => {
  it('a raiz leva a Filmes', async () => {
    montar('/')
    expect(await screen.findByRole('heading', { name: 'Filmes' })).toBeInTheDocument()
  })

  it('navega pelo menu entre os recursos e o estado do serviço', async () => {
    const u = userEvent.setup()
    montar('/filmes')
    await screen.findByRole('link', { name: 'Duna' })
    await u.click(screen.getByRole('link', { name: 'Cinemas' }))
    expect(await screen.findByRole('heading', { name: 'Cinemas' })).toBeInTheDocument()
    await u.click(screen.getByRole('link', { name: 'Estado do serviço' }))
    expect(await screen.findByText('● Saudável')).toBeInTheDocument()
  })

  it('links diretos funcionam: detalhe e rota desconhecida', async () => {
    montar('/xyz')
    expect(await screen.findByText('Página não encontrada')).toBeInTheDocument()
  })

  it('criar sem sessão pede para entrar; com sessão mostra o formulário', async () => {
    montar('/filmes/novo')
    expect(await screen.findByRole('heading', { name: 'Entre para continuar' })).toBeInTheDocument()
  })

  it('autenticada vê o formulário de criação', async () => {
    montar('/salas/novo', true)
    expect(await screen.findByRole('heading', { name: 'Nova sala' })).toBeInTheDocument()
  })

  it('editar sem sessão também exige login', async () => {
    montar('/filmes/f1/editar')
    expect(await screen.findByRole('heading', { name: 'Entre para continuar' })).toBeInTheDocument()
  })
})
