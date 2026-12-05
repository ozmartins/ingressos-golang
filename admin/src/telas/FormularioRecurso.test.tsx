// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { respostaJson } from '../api/fakes'
import { fetchRoteado, montarRotas } from '../testes/montar'
import { FormularioRecurso } from './FormularioRecurso'

const rotas = (
  <>
    <Route index element={<p>lista</p>} />
    <Route path="novo" element={<FormularioRecurso />} />
    <Route path=":id/editar" element={<FormularioRecurso />} />
  </>
)

const CINEMA_ID = '0b7f4d32-5a3a-4d0e-9d1f-3f4b3c1d2e10'

/** Abre a lista de um campo relacionado (quando já carregou) e escolhe a opção. */
async function escolher(u: ReturnType<typeof userEvent.setup>, rotulo: RegExp, opcao: string) {
  const campo = await screen.findByLabelText(rotulo)
  await waitFor(() => expect(campo).toBeEnabled())
  await u.click(campo)
  await u.click(await screen.findByRole('option', { name: opcao }))
}

async function preencherFilme(u: ReturnType<typeof userEvent.setup>) {
  await u.type(screen.getByLabelText(/^Título/), 'Duna')
  await u.type(screen.getByLabelText(/^Duração/), '155')
  await u.type(screen.getByLabelText(/^Classificação/), '12')
  await u.type(screen.getByLabelText(/^Gênero/), 'Ficção')
}

describe('FormularioRecurso — criar', () => {
  it('enviar vazio sinaliza todos os obrigatórios de uma vez, foca o primeiro e não chama a API', async () => {
    const u = userEvent.setup()
    const { fn, chamadas } = fetchRoteado(() => respostaJson(201, {}))
    montarRotas(rotas, { fetchFn: fn, rota: '/filmes/novo', autenticada: true })
    await u.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(screen.getAllByText('campo obrigatório')).toHaveLength(4)
    expect(screen.getByLabelText(/^Título/)).toHaveFocus()
    expect(chamadas).toHaveLength(0)
  })

  it('envio válido faz POST com o corpo montado, avisa e volta à lista', async () => {
    const u = userEvent.setup()
    const { fn, chamadas } = fetchRoteado(() => respostaJson(201, { id: '9' }))
    montarRotas(rotas, { fetchFn: fn, rota: '/filmes/novo', autenticada: true })
    expect(screen.getByRole('heading', { name: 'Novo filme' })).toBeInTheDocument()
    await preencherFilme(u)
    await u.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('lista')).toBeInTheDocument()
    expect(chamadas).toHaveLength(1)
    expect(chamadas[0]).toMatchObject({ metodo: 'POST', url: '/catalogo/api/v1/filmes', autorizacao: 'Bearer tok' })
    expect(chamadas[0].corpo).toEqual({
      titulo: 'Duna',
      duracao_minutos: 155,
      classificacao_etaria: '12',
      genero: 'Ficção',
      status: 'EM_CARTAZ',
    })
    expect(await screen.findByText('Filme cadastrado com sucesso.')).toBeInTheDocument()
  })

  it('erro 400 da API aparece junto do campo e preserva o que foi digitado', async () => {
    const u = userEvent.setup()
    const { fn } = fetchRoteado(() =>
      respostaJson(400, { title: 'Entrada inválida', errors: [{ campo: 'titulo', mensagem: 'título já cadastrado' }] }),
    )
    montarRotas(rotas, { fetchFn: fn, rota: '/filmes/novo', autenticada: true })
    await preencherFilme(u)
    await u.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('título já cadastrado')).toBeInTheDocument()
    expect(screen.getByLabelText(/^Título/)).toHaveValue('Duna')
    expect(screen.getByLabelText(/^Título/)).toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByText('lista')).not.toBeInTheDocument()
  })

  it('duplo clique em Salvar envia uma única requisição', async () => {
    const u = userEvent.setup()
    const { fn, chamadas } = fetchRoteado(() => new Promise<Response>((r) => setTimeout(() => r(respostaJson(201, {})), 20)))
    montarRotas(rotas, { fetchFn: fn, rota: '/filmes/novo', autenticada: true })
    await preencherFilme(u)
    const botao = screen.getByRole('button', { name: 'Salvar' })
    await u.dblClick(botao)
    await screen.findByText('lista')
    expect(chamadas).toHaveLength(1)
  })

  it('401 da API zera a sessão e avisa para entrar de novo', async () => {
    const u = userEvent.setup()
    const { fn } = fetchRoteado(() => respostaJson(401, null))
    montarRotas(rotas, { fetchFn: fn, rota: '/filmes/novo', autenticada: true })
    await preencherFilme(u)
    await u.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText(/Sua sessão expirou/)).toBeInTheDocument()
  })

  it('403 mostra falta de permissão', async () => {
    const u = userEvent.setup()
    const { fn } = fetchRoteado(() => respostaJson(403, null))
    montarRotas(rotas, { fetchFn: fn, rota: '/filmes/novo', autenticada: true })
    await preencherFilme(u)
    await u.click(screen.getByRole('button', { name: 'Salvar' }))
    expect((await screen.findAllByText(/Sem permissão/)).length).toBeGreaterThan(0)
  })

  it('Cancelar volta à lista sem enviar', async () => {
    const u = userEvent.setup()
    const { fn, chamadas } = fetchRoteado(() => respostaJson(201, {}))
    montarRotas(rotas, { fetchFn: fn, rota: '/filmes/novo', autenticada: true })
    await u.click(screen.getByRole('link', { name: 'Cancelar' }))
    expect(await screen.findByText('lista')).toBeInTheDocument()
    expect(chamadas).toHaveLength(0)
  })
})

describe('FormularioRecurso — teclado', () => {
  it('preenche e envia o formulário só com teclado (Tab e Enter)', async () => {
    const u = userEvent.setup()
    const { fn, chamadas } = fetchRoteado(() => respostaJson(201, {}))
    montarRotas(rotas, { fetchFn: fn, rota: '/cinemas/novo', autenticada: true })
    await u.tab() // link das migalhas
    await u.tab()
    await u.keyboard('Cine')
    await u.tab()
    await u.keyboard('Floripa')
    await u.tab()
    await u.keyboard('sc')
    await u.tab()
    await u.keyboard('Rua A{Enter}')
    await screen.findByText('lista')
    expect(chamadas[0].corpo).toMatchObject({ nome: 'Cine', cidade: 'Floripa', estado: 'SC', endereco: 'Rua A' })
  })
})

describe('FormularioRecurso — sala', () => {
  it('cria sala escolhendo o cinema e adicionando fileiras', async () => {
    const u = userEvent.setup()
    const { fn, chamadas } = fetchRoteado((c) =>
      c.metodo === 'GET' ? respostaJson(200, { itens: [{ id: CINEMA_ID, nome: 'Cine UFSC' }] }) : respostaJson(201, { id: 's1' }),
    )
    montarRotas(rotas, { fetchFn: fn, rota: '/salas/novo', autenticada: true })
    await escolher(u, /^Cinema/, 'Cine UFSC')
    await u.type(screen.getByLabelText(/Número da sala/), '1')
    await u.selectOptions(screen.getByLabelText(/Tipo de tela/), '2D')
    await u.type(screen.getByLabelText('Letra da fileira 1'), 'a')
    await u.type(screen.getByLabelText('Assentos da fileira 1'), '10')
    await u.click(screen.getByRole('button', { name: 'Adicionar fileira' }))
    await u.type(screen.getByLabelText('Letra da fileira 2'), 'b')
    await u.type(screen.getByLabelText('Assentos da fileira 2'), '8')
    await u.selectOptions(screen.getByLabelText('Tipo dos assentos da fileira 2'), 'PCD')
    await u.click(screen.getByRole('button', { name: 'Salvar' }))
    await screen.findByText('lista')
    const post = chamadas.find((c) => c.metodo === 'POST')!
    expect(post.corpo).toMatchObject({
      cinema_id: CINEMA_ID,
      numero: 1,
      tipo_tela: '2D',
      fileiras: [
        { fileira: 'A', assentos: 10, tipo: 'NORMAL' },
        { fileira: 'B', assentos: 8, tipo: 'PCD' },
      ],
    })
  })
})

describe('FormularioRecurso — sessão', () => {
  const FILME = '1b7f4d32-5a3a-4d0e-9d1f-3f4b3c1d2e10'
  const OUTRO_CINEMA = '2b7f4d32-5a3a-4d0e-9d1f-3f4b3c1d2e10'
  const SALA = '3b7f4d32-5a3a-4d0e-9d1f-3f4b3c1d2e10'

  function responder(c: { url: string; metodo: string }) {
    if (c.metodo !== 'GET') return respostaJson(201, { id: 'n1' })
    if (c.url.includes('/filmes')) return respostaJson(200, { itens: [{ id: FILME, titulo: 'Duna' }] })
    if (c.url.includes('/cinemas'))
      return respostaJson(200, { itens: [{ id: CINEMA_ID, nome: 'Cine UFSC' }, { id: OUTRO_CINEMA, nome: 'Cine Centro' }] })
    const doCinema = new URL(c.url, 'http://x').searchParams.get('cinema_id')
    return respostaJson(200, {
      itens: doCinema === CINEMA_ID ? [{ id: SALA, cinema_id: CINEMA_ID, cinema_nome: 'Cine UFSC', numero: 1, tipo_tela: '2D' }] : [],
    })
  }

  it('sala só lista as do cinema escolhido; o cinema não vai no corpo', async () => {
    const u = userEvent.setup()
    const { fn, chamadas } = fetchRoteado(responder)
    montarRotas(rotas, { fetchFn: fn, rota: '/sessoes/novo', autenticada: true })
    expect(screen.getByRole('heading', { name: 'Nova sessão' })).toBeInTheDocument()
    const sala = screen.getByLabelText(/^Sala/)
    expect(sala).toBeDisabled()
    expect(sala).toHaveTextContent('Escolha o cinema primeiro')

    await escolher(u, /^Filme/, 'Duna')
    await escolher(u, /^Cinema/, 'Cine UFSC')
    await escolher(u, /^Sala/, 'Cine UFSC · Sala 1 · 2D')
    expect(chamadas.some((c) => c.url.includes('/salas') && c.url.includes(`cinema_id=${CINEMA_ID}`))).toBe(true)

    await u.type(screen.getByLabelText(/^Início/), '2026-12-20T20:00')
    await u.selectOptions(screen.getByLabelText(/^Idioma/), 'DUBLADO')
    await u.type(screen.getByLabelText(/^Preço/), '30')
    await u.click(screen.getByRole('button', { name: 'Salvar' }))
    await screen.findByText('lista')
    const post = chamadas.find((c) => c.metodo === 'POST')!
    expect(post.corpo).toMatchObject({ filme_id: FILME, sala_id: SALA })
    expect(post.corpo).not.toHaveProperty('cinema_id')
  })

  it('trocar o cinema limpa a sala escolhida', async () => {
    const u = userEvent.setup()
    const { fn } = fetchRoteado(responder)
    montarRotas(rotas, { fetchFn: fn, rota: '/sessoes/novo', autenticada: true })
    await escolher(u, /^Cinema/, 'Cine UFSC')
    await escolher(u, /^Sala/, 'Cine UFSC · Sala 1 · 2D')
    await escolher(u, /^Cinema/, 'Cine Centro')
    await waitFor(() => expect(screen.getByLabelText(/^Sala/)).toHaveTextContent('Selecione'))
  })
})

describe('FormularioRecurso — editar', () => {
  it('carrega o registro, preenche os campos e envia PUT', async () => {
    const u = userEvent.setup()
    const { fn, chamadas } = fetchRoteado((c) =>
      c.metodo === 'GET'
        ? respostaJson(200, { id: 'c1', nome: 'Cine UFSC', cidade: 'Florianópolis', estado: 'SC', endereco: 'Rua A', ativo: true })
        : respostaJson(200, { id: 'c1' }),
    )
    montarRotas(rotas, { fetchFn: fn, rota: '/cinemas/c1/editar', autenticada: true })
    const nome = await screen.findByLabelText(/^Nome/)
    expect(nome).toHaveValue('Cine UFSC')
    expect(screen.getByRole('heading', { name: 'Editar cinema' })).toBeInTheDocument()
    await u.clear(nome)
    await u.type(nome, 'Cine Centro')
    await u.click(screen.getByRole('checkbox', { name: 'Ativo' }))
    await u.click(screen.getByRole('button', { name: 'Salvar' }))
    await screen.findByText('lista')
    const put = chamadas.find((c) => c.metodo === 'PUT')!
    expect(put.url).toBe('/catalogo/api/v1/cinemas/c1')
    expect(put.corpo).toMatchObject({ nome: 'Cine Centro', cidade: 'Florianópolis', estado: 'SC', ativo: false })
  })

  it('editar sala não mostra cinema nem fileiras', async () => {
    const { fn } = fetchRoteado(() => respostaJson(200, { id: 's1', numero: 2, tipo_tela: 'IMAX', ativo: true }))
    montarRotas(rotas, { fetchFn: fn, rota: '/salas/s1/editar', autenticada: true })
    await screen.findByLabelText(/Número da sala/)
    expect(screen.queryByLabelText(/^Cinema/)).not.toBeInTheDocument()
    expect(screen.queryByText('Fileiras')).not.toBeInTheDocument()
  })

  it('registro inexistente mostra erro sem formulário', async () => {
    const { fn } = fetchRoteado(() => respostaJson(404, { title: 'Not Found' }))
    montarRotas(rotas, { fetchFn: fn, rota: '/filmes/x/editar', autenticada: true })
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())
    expect(screen.queryByRole('button', { name: 'Salvar' })).not.toBeInTheDocument()
  })
})
