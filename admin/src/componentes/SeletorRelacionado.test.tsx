// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { BASE_TESTE, respostaJson } from '../api/fakes'
import type { Relacionado } from '../api/recursos'
import { ProvedorSessao } from '../sessao/ContextoSessao'
import { fetchRoteado } from '../testes/montar'
import { SeletorRelacionado } from './SeletorRelacionado'

const FILMES: Relacionado = { recurso: 'filmes', rotuloItem: (o) => String(o.titulo) }

/** Duas páginas de filmes: a primeira avisa que há próxima. */
function paginado() {
  return fetchRoteado((c) => {
    const u = new URL(c.url, 'http://x')
    if (u.pathname.endsWith('/filmes/f9')) return respostaJson(200, { id: 'f9', titulo: 'Filme distante' })
    const p = Number(u.searchParams.get('page') ?? '1')
    return respostaJson(200, {
      itens: [{ id: `f${p}`, titulo: `Filme ${p}` }],
      pagina: { pagina: p, tamanho: 1, total: 2, tem_proxima: p < 2 },
    })
  })
}

function montar(fn: typeof fetch, valor = '', onMudar = vi.fn()) {
  render(
    <ProvedorSessao fetchFn={fn} base={BASE_TESTE}>
      <label htmlFor="sel">Filme</label>
      <SeletorRelacionado id="sel" relacionado={FILMES} valor={valor} onMudar={onMudar} rotuloVazio="Selecione" />
    </ProvedorSessao>,
  )
  return onMudar
}

describe('SeletorRelacionado', () => {
  it('pede a próxima página ao chegar ao fim da lista', async () => {
    const u = userEvent.setup()
    const { fn, chamadas } = paginado()
    montar(fn)
    const botao = screen.getByLabelText('Filme')
    await waitFor(() => expect(botao).toBeEnabled())
    await u.click(botao)
    expect(await screen.findByRole('option', { name: 'Filme 2' })).toBeInTheDocument()
    const paginas = chamadas.map((c) => new URL(c.url, 'http://x').searchParams)
    expect(paginas.map((p) => p.get('page'))).toEqual(['1', '2'])
    expect(paginas.every((p) => p.get('page_size') === '100')).toBe(true)
    expect(screen.queryByText('Carregando mais…')).not.toBeInTheDocument()
  })

  it('escolhe pelo teclado e fecha com Escape', async () => {
    const u = userEvent.setup()
    const { fn } = paginado()
    const onMudar = montar(fn)
    const botao = screen.getByLabelText('Filme')
    await waitFor(() => expect(botao).toBeEnabled())
    botao.focus()
    await u.keyboard('{ArrowDown}')
    expect(screen.getByRole('listbox')).toHaveFocus()
    await u.keyboard('{ArrowDown}{Enter}')
    expect(onMudar).toHaveBeenCalledWith('f1')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(botao).toHaveFocus()

    await u.click(botao)
    await u.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('mostra o rótulo de um valor que não está nas páginas carregadas', async () => {
    const { fn } = paginado()
    montar(fn, 'f9')
    await waitFor(() => expect(screen.getByLabelText('Filme')).toHaveTextContent('Filme distante'))
  })

  it('cai para texto (UUID) se a listagem falhar', async () => {
    const { fn } = fetchRoteado(() => respostaJson(503, {}))
    montar(fn)
    await waitFor(() => expect(screen.getByLabelText('Filme').tagName).toBe('INPUT'))
  })
})
