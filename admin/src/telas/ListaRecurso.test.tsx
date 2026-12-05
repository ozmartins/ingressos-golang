// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { respostaJson } from '../api/fakes'
import { fetchRoteado, montarRotas } from '../testes/montar'
import { ListaRecurso } from './ListaRecurso'

const filmes = [
  { id: 'a1', titulo: 'Duna', duracao_minutos: 155, classificacao_etaria: '12', genero: 'Ficção', status: 'EM_CARTAZ' },
]
const pagina = (total = 1, extra = {}) => ({ itens: filmes, pagina: { pagina: 1, tamanho: 20, total, tem_proxima: false, ...extra } })

const rotas = <Route index element={<ListaRecurso />} />

describe('ListaRecurso', () => {
  it('mostra carregando e depois a tabela, sem botões de escrita para visitante', async () => {
    const { fn } = fetchRoteado(() => respostaJson(200, pagina()))
    montarRotas(rotas, { fetchFn: fn, rota: '/filmes' })
    expect(screen.getByRole('status')).toHaveTextContent('Carregando')
    expect(await screen.findByRole('link', { name: 'Duna' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Filmes' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Novo/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remover' })).not.toBeInTheDocument()
    expect(screen.getByText(/Entre para criar, editar ou remover/)).toBeInTheDocument()
  })

  it('autenticada vê Novo, Editar e Remover', async () => {
    const { fn } = fetchRoteado(() => respostaJson(200, pagina()))
    montarRotas(rotas, { fetchFn: fn, rota: '/filmes', autenticada: true })
    expect(await screen.findByRole('link', { name: 'Novo filme' })).toHaveAttribute('href', '/filmes/novo')
    expect(screen.getByRole('link', { name: 'Editar' })).toHaveAttribute('href', '/filmes/a1/editar')
    expect(screen.getByRole('button', { name: 'Remover' })).toBeInTheDocument()
  })

  it('o botão de criar concorda com o gênero do recurso (Nova sala, Nova sessão)', async () => {
    const vazia = { itens: [], pagina: { pagina: 1, tamanho: 20, total: 0, tem_proxima: false } }
    const { fn } = fetchRoteado(() => respostaJson(200, vazia))
    const { unmount } = montarRotas(rotas, { fetchFn: fn, rota: '/salas', autenticada: true })
    expect((await screen.findAllByRole('link', { name: 'Nova sala' })).length).toBeGreaterThan(0)
    unmount()
    montarRotas(rotas, { fetchFn: fn, rota: '/sessoes', autenticada: true })
    expect((await screen.findAllByRole('link', { name: 'Nova sessão' })).length).toBeGreaterThan(0)
  })

  it('lista vazia mostra mensagem (e ação de criar se autenticada)', async () => {
    const { fn } = fetchRoteado(() => respostaJson(200, { itens: [], pagina: { pagina: 1, tamanho: 20, total: 0, tem_proxima: false } }))
    montarRotas(rotas, { fetchFn: fn, rota: '/cinemas', autenticada: true })
    expect(await screen.findByText(/Nenhum registro encontrado/)).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Novo cinema' }).length).toBeGreaterThan(0)
  })

  it('erro mostra mensagem e Tentar de novo refaz a consulta', async () => {
    const u = userEvent.setup()
    let falhar = true
    const { fn, chamadas } = fetchRoteado(() => (falhar ? respostaJson(503, { title: 'Serviço indisponível' }) : respostaJson(200, pagina())))
    montarRotas(rotas, { fetchFn: fn, rota: '/filmes' })
    expect(await screen.findByRole('alert')).toHaveTextContent('Serviço indisponível')
    falhar = false
    await u.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByRole('link', { name: 'Duna' })).toBeInTheDocument()
    expect(chamadas).toHaveLength(2)
  })

  it('lê página e filtros da URL e envia à API', async () => {
    const { fn, chamadas } = fetchRoteado(() => respostaJson(200, pagina(41, { pagina: 2, tem_proxima: true })))
    montarRotas(rotas, { fetchFn: fn, rota: '/filmes?page=2&status=BREVE' })
    await screen.findByRole('link', { name: 'Duna' })
    expect(chamadas[0].url).toBe('/catalogo/api/v1/filmes?page=2&page_size=20&status=BREVE')
    expect(screen.getByText('Página 2 de 3 · 41 registros')).toBeInTheDocument()
  })

  it('mudar de página e de filtro refaz a consulta', async () => {
    const u = userEvent.setup()
    const { fn, chamadas } = fetchRoteado(() => respostaJson(200, pagina(41, { tem_proxima: true })))
    montarRotas(rotas, { fetchFn: fn, rota: '/filmes' })
    await screen.findByRole('link', { name: 'Duna' })
    await u.click(screen.getByRole('button', { name: 'Próxima' }))
    await waitFor(() => expect(chamadas.at(-1)!.url).toContain('page=2'))
    await u.selectOptions(screen.getByLabelText('Status'), 'BREVE')
    await waitFor(() => expect(chamadas.at(-1)!.url).toBe('/catalogo/api/v1/filmes?page=1&page_size=20&status=BREVE'))
  })

  it('remover só chama a API após confirmar; cancelar não remove', async () => {
    const u = userEvent.setup()
    const { fn, chamadas } = fetchRoteado((c) => (c.metodo === 'DELETE' ? new Response(null, { status: 204 }) : respostaJson(200, pagina())))
    montarRotas(rotas, { fetchFn: fn, rota: '/filmes', autenticada: true })
    await screen.findByRole('link', { name: 'Duna' })

    await u.click(screen.getByRole('button', { name: 'Remover' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('«Duna»')
    await u.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(chamadas.some((c) => c.metodo === 'DELETE')).toBe(false)

    await u.click(screen.getByRole('button', { name: 'Remover' }))
    await u.click(within_dialogo('Remover'))
    await waitFor(() => expect(chamadas.filter((c) => c.metodo === 'DELETE')).toHaveLength(1))
    expect(chamadas.find((c) => c.metodo === 'DELETE')!.url).toBe('/catalogo/api/v1/filmes/a1')
    expect(await screen.findByText('Filme removido.')).toBeInTheDocument()
  })

  it('remoção recusada (409) mostra a mensagem da API e mantém o registro', async () => {
    const u = userEvent.setup()
    const { fn } = fetchRoteado((c) =>
      c.metodo === 'DELETE' ? respostaJson(409, { title: 'Cinema possui salas' }) : respostaJson(200, pagina()),
    )
    montarRotas(rotas, { fetchFn: fn, rota: '/filmes', autenticada: true })
    await screen.findByRole('link', { name: 'Duna' })
    await u.click(screen.getByRole('button', { name: 'Remover' }))
    await u.click(within_dialogo('Remover'))
    expect(await screen.findByText(/Cinema possui salas/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Duna' })).toBeInTheDocument()
  })
})

function within_dialogo(nome: string) {
  const d = screen.getByRole('dialog')
  const b = Array.from(d.querySelectorAll('button')).find((x) => x.textContent === nome)
  if (!b) throw new Error(`botão ${nome} não encontrado no diálogo`)
  return b
}
