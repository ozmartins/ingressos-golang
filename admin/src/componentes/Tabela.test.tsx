// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { RECURSOS } from '../api/recursos'
import { Tabela } from './Tabela'

const filmes = [
  { id: 'a1', titulo: 'Duna', duracao_minutos: 155, classificacao_etaria: '12', genero: 'Ficção', status: 'EM_CARTAZ' },
  { id: 'b2', titulo: 'Tenet', duracao_minutos: 150, classificacao_etaria: '14', genero: 'Ação', status: 'BREVE' },
]

describe('Tabela', () => {
  it('mostra cabeçalhos em português, valores formatados e link para o detalhe', () => {
    render(
      <MemoryRouter>
        <Tabela recurso={RECURSOS.filmes} itens={filmes} />
      </MemoryRouter>,
    )
    expect(screen.getAllByRole('columnheader').map((c) => c.textContent)).toEqual([
      'Título',
      'Duração',
      'Classificação',
      'Gênero',
      'Status',
    ])
    expect(screen.getByRole('link', { name: 'Duna' })).toHaveAttribute('href', '/filmes/a1')
    expect(screen.getByText('155 min')).toBeInTheDocument()
    expect(screen.getByText('Em breve')).toBeInTheDocument()
    expect(screen.queryByText('Ações')).not.toBeInTheDocument()
  })

  it('renderiza a coluna de ações quando fornecida', () => {
    render(
      <MemoryRouter>
        <Tabela recurso={RECURSOS.filmes} itens={filmes} acoes={(o) => <button>editar {String(o.titulo)}</button>} />
      </MemoryRouter>,
    )
    const linha = screen.getByRole('row', { name: /Duna/ })
    expect(within(linha).getByRole('button', { name: 'editar Duna' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Ações' })).toBeInTheDocument()
  })

  it('o contêiner rola na horizontal e é focável por teclado', () => {
    render(
      <MemoryRouter>
        <Tabela recurso={RECURSOS.filmes} itens={filmes} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('region', { name: 'Tabela de filmes' })).toHaveAttribute('tabindex', '0')
  })
})
