// @vitest-environment jsdom
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { respostaJson } from '../api/fakes'
import { fetchRoteado, montarRotas } from '../testes/montar'
import { DetalheRecurso } from './DetalheRecurso'

const rotas = (
  <>
    <Route index element={<p>lista</p>} />
    <Route path=":id" element={<DetalheRecurso />} />
  </>
)

const cinema = { id: 'c1', nome: 'Cine UFSC', endereco: 'Rua A, 1', cidade: 'Florianópolis', estado: 'SC', ativo: true }

describe('DetalheRecurso', () => {
  it('mostra os campos formatados', async () => {
    const { fn, chamadas } = fetchRoteado(() => respostaJson(200, cinema))
    montarRotas(rotas, { fetchFn: fn, rota: '/cinemas/c1' })
    expect(await screen.findByRole('heading', { name: 'Cine UFSC' })).toBeInTheDocument()
    expect(screen.getByText('Florianópolis/SC')).toBeInTheDocument()
    expect(screen.getByText('Ativo')).toBeInTheDocument()
    expect(chamadas[0].url).toBe('/catalogo/api/v1/cinemas/c1')
    expect(screen.queryByRole('link', { name: 'Editar' })).not.toBeInTheDocument()
  })

  it('autenticada vê Editar e Remover; remover confirmado volta à lista', async () => {
    const u = userEvent.setup()
    const { fn } = fetchRoteado((c) => (c.metodo === 'DELETE' ? new Response(null, { status: 204 }) : respostaJson(200, cinema)))
    montarRotas(rotas, { fetchFn: fn, rota: '/cinemas/c1', autenticada: true })
    expect(await screen.findByRole('link', { name: 'Editar' })).toHaveAttribute('href', '/cinemas/c1/editar')
    await u.click(screen.getByRole('button', { name: 'Remover' }))
    await u.click(screen.getByRole('dialog').querySelectorAll('button')[1])
    expect(await screen.findByText('lista')).toBeInTheDocument()
  })

  it('404 mostra "não encontrado" sem botão de nova tentativa', async () => {
    const { fn } = fetchRoteado(() => respostaJson(404, { title: 'Not Found' }))
    montarRotas(rotas, { fetchFn: fn, rota: '/salas/x' })
    expect(await screen.findByRole('alert')).toHaveTextContent('Sala não encontrada.')
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).not.toBeInTheDocument()
  })

  it('recurso inválido na URL cai na rota de fallback', async () => {
    const { fn } = fetchRoteado(() => respostaJson(200, {}))
    montarRotas(rotas, { fetchFn: fn, rota: '/xyz/1' })
    expect(await screen.findByText('Página não encontrada')).toBeInTheDocument()
  })
})
