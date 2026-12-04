import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NaoAutenticado } from '../api/http'
import type { Cinema, Filme, Ingresso, Sala } from '../api/tipos'
import type { Sessao } from '../dominio/keycloak'
import { PaginaMeusIngressos, type CarregadoresMeusIngressos } from './PaginaMeusIngressos'

const login: Sessao = { accessToken: 'tok', idToken: null, expiraEm: Date.now() + 60_000 }
const AGORA = new Date('2026-12-01T00:00:00Z').getTime()

const ingresso = (id: string, extra: Partial<Ingresso> = {}): Ingresso => ({
  ingresso_id: id,
  reserva_id: `r-${id}`,
  codigo_qr: `CIN1.codigo-${id}`,
  status: 'VALIDO',
  criado_em: '2026-11-01T10:00:00Z',
  sessao_id: 's1',
  poltronas: ['A1', 'A2'],
  ...extra,
})

function carregadores(lista: Ingresso[] | Error, extra: Partial<CarregadoresMeusIngressos> = {}): Partial<CarregadoresMeusIngressos> {
  return {
    listar: vi.fn(() => (lista instanceof Error ? Promise.reject(lista) : Promise.resolve(lista))),
    catalogo: {
      sessao: (id) =>
        Promise.resolve(
          id === 's1'
            ? { id, filme_id: 'f1', sala_id: 'sa1', data_hora_inicio: '2026-12-20T20:00:00Z', idioma: 'DUBLADO', preco_base: '30.00', status: 'AGENDADA' }
            : null,
        ),
      filme: () => Promise.resolve({ id: 'f1', titulo: 'Rocky', classificacao_etaria: '12' } as Filme),
      sala: () => Promise.resolve({ id: 'sa1', cinema_id: 'c1', numero: 3 } as Sala),
      cinema: () => Promise.resolve({ id: 'c1', nome: 'Cine Centro' } as Cinema),
    },
    irParaLogin: () => undefined,
    agora: () => AGORA,
    ...extra,
  }
}

afterEach(() => {
  window.history.replaceState(null, '', '/')
  sessionStorage.clear()
})

describe('PaginaMeusIngressos', () => {
  it('deslogado: redireciona ao login com retorno à página', () => {
    window.history.replaceState(null, '', '/meus-ingressos')
    const irParaLogin = vi.fn()
    render(<PaginaMeusIngressos sessao={null} carregadores={carregadores([], { irParaLogin })} />)
    expect(irParaLogin).toHaveBeenCalledWith('/meus-ingressos')
  })

  it('lista cada ingresso com filme, cinema, sala, horário, assentos e situação', async () => {
    const c = carregadores([ingresso('i1')])
    render(<PaginaMeusIngressos sessao={login} carregadores={c} />)
    const cartao = await screen.findByRole('article', { name: 'Rocky' })
    expect(c.listar).toHaveBeenCalledWith('tok')
    expect(within(cartao).getByText(/Cine Centro · Sala 3/)).toBeInTheDocument()
    expect(within(cartao).getByText('Assentos: A1, A2')).toBeInTheDocument()
    expect(within(cartao).getByText('Válido')).toBeInTheDocument()
    expect(within(cartao).getByText('CIN1.codigo-i1')).toBeInTheDocument()
  })

  it('ingresso sem sessão conhecida aparece sem os detalhes; utilizado não mostra o código', async () => {
    render(
      <PaginaMeusIngressos
        sessao={login}
        carregadores={carregadores([ingresso('antigo', { sessao_id: null, poltronas: [] }), ingresso('usado', { status: 'UTILIZADO' })])}
      />,
    )
    const antigo = await screen.findByRole('article', { name: 'Ingresso' })
    expect(within(antigo).getByText('Detalhes da sessão indisponíveis.')).toBeInTheDocument()
    const usado = screen.getByRole('article', { name: 'Rocky' })
    expect(within(usado).getByText('Utilizado')).toBeInTheDocument()
    expect(within(usado).queryByText('CIN1.codigo-usado')).toBeNull()
  })

  it('filtra por situação', async () => {
    render(<PaginaMeusIngressos sessao={login} carregadores={carregadores([ingresso('v'), ingresso('u', { status: 'UTILIZADO', sessao_id: null })])} />)
    await screen.findAllByRole('article')
    expect(screen.getAllByRole('article')).toHaveLength(2)
    await userEvent.click(screen.getByRole('button', { name: 'Utilizados' }))
    expect(screen.getByRole('button', { name: 'Utilizados' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getAllByRole('article')).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Cancelados' }))
    expect(screen.getByText('Nenhum ingresso nesta situação.')).toBeInTheDocument()
  })

  it('sem ingressos: convida a ver os filmes', async () => {
    render(<PaginaMeusIngressos sessao={login} carregadores={carregadores([])} />)
    expect(await screen.findByText('Você ainda não tem ingressos.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver filmes em cartaz' })).toHaveAttribute('href', '/')
  })

  it('falha: avisa e permite tentar de novo', async () => {
    const c = carregadores(new Error('503'))
    render(<PaginaMeusIngressos sessao={login} carregadores={c} />)
    expect(await screen.findByText('Não foi possível carregar seus ingressos.')).toBeInTheDocument()
    vi.mocked(c.listar!).mockResolvedValue([ingresso('i1')])
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(await screen.findByRole('article', { name: 'Rocky' })).toBeInTheDocument()
  })

  it('token recusado: limpa o login e volta a esta página depois de entrar', async () => {
    window.history.replaceState(null, '', '/meus-ingressos')
    const irParaLogin = vi.fn()
    render(<PaginaMeusIngressos sessao={login} carregadores={carregadores(new NaoAutenticado(), { irParaLogin })} />)
    await vi.waitFor(() => expect(irParaLogin).toHaveBeenCalledWith('/meus-ingressos'))
  })
})
