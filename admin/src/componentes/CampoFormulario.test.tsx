// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { BASE_TESTE, fakeFetch, respostaJson } from '../api/fakes'
import { FORMULARIOS, type CampoDef } from '../api/formularios'
import { ProvedorSessao } from '../sessao/ContextoSessao'
import { CampoFormulario } from './CampoFormulario'

const campo = (chave: string, lista = 'filmes.criar'): CampoDef => FORMULARIOS[lista].find((c) => c.chave === chave)!

describe('CampoFormulario', () => {
  it('texto obrigatório tem rótulo associado, required e erro anunciado', () => {
    render(<CampoFormulario campo={campo('titulo')} valor="" erro="campo obrigatório" onMudar={() => {}} />)
    const entrada = screen.getByLabelText(/^Título/)
    expect(entrada).toBeRequired()
    expect(entrada).toHaveAttribute('aria-invalid', 'true')
    expect(entrada).toHaveAccessibleDescription('campo obrigatório')
    expect(screen.getByRole('alert')).toHaveTextContent('campo obrigatório')
  })

  it('inteiro usa input number; sinopse usa textarea; data usa datetime-local', () => {
    const { unmount } = render(<CampoFormulario campo={campo('duracao_minutos')} valor="" onMudar={() => {}} />)
    expect(screen.getByLabelText(/Duração/)).toHaveAttribute('type', 'number')
    unmount()
    const r2 = render(<CampoFormulario campo={campo('sinopse')} valor="" onMudar={() => {}} />)
    expect(screen.getByLabelText('Sinopse').tagName).toBe('TEXTAREA')
    r2.unmount()
    render(<CampoFormulario campo={campo('data_hora_inicio', 'sessoes.criar')} valor="" onMudar={() => {}} />)
    expect(screen.getByLabelText(/Início/)).toHaveAttribute('type', 'datetime-local')
  })

  it('opção mostra rótulos legíveis, valor padrão e dispara onMudar com o valor canônico', async () => {
    const u = userEvent.setup()
    const onMudar = vi.fn()
    render(<CampoFormulario campo={campo('status')} valor="EM_CARTAZ" onMudar={onMudar} />)
    expect(screen.getByText('Padrão: Em cartaz')).toBeInTheDocument()
    await u.selectOptions(screen.getByLabelText('Status'), 'Fora de cartaz')
    expect(onMudar).toHaveBeenCalledWith('FORA_DE_CARTAZ')
  })

  it('lógico vira caixa de marcação', async () => {
    const u = userEvent.setup()
    const onMudar = vi.fn()
    render(<CampoFormulario campo={campo('ativo', 'cinemas.criar')} valor="true" onMudar={onMudar} />)
    const caixa = screen.getByRole('checkbox', { name: 'Ativo' })
    expect(caixa).toBeChecked()
    await u.click(caixa)
    expect(onMudar).toHaveBeenCalledWith('false')
  })

  it('uuid relacionado vira select populado pelo catálogo', async () => {
    const { fn } = fakeFetch(() => respostaJson(200, { itens: [{ id: 'c1', nome: 'Cine UFSC' }] }))
    render(
      <ProvedorSessao fetchFn={fn} base={BASE_TESTE}>
        <CampoFormulario
          campo={campo('cinema_id', 'salas.criar')}
          valor=""
          relacionado={{ recurso: 'cinemas', rotuloItem: (o) => String(o.nome) }}
          onMudar={() => {}}
        />
      </ProvedorSessao>,
    )
    const u = userEvent.setup()
    const campoCinema = screen.getByLabelText(/Cinema/)
    expect(campoCinema).toHaveAttribute('aria-haspopup', 'listbox')
    await waitFor(() => expect(campoCinema).toBeEnabled())
    await u.click(campoCinema)
    expect(await screen.findByRole('option', { name: 'Cine UFSC' })).toBeInTheDocument()
  })

  it('uuid relacionado cai para texto se a listagem falhar', async () => {
    const { fn } = fakeFetch(() => respostaJson(503, {}))
    render(
      <ProvedorSessao fetchFn={fn} base={BASE_TESTE}>
        <CampoFormulario
          campo={campo('cinema_id', 'salas.criar')}
          valor=""
          relacionado={{ recurso: 'cinemas', rotuloItem: () => '' }}
          onMudar={() => {}}
        />
      </ProvedorSessao>,
    )
    expect(await screen.findByPlaceholderText('Id (UUID)')).toBeInTheDocument()
  })
})
