import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NaoAutenticado } from '../api/http'
import { ReservaExpirada, SessaoCancelada } from '../api/pagamento'
import type { Ingresso, StatusPagamento } from '../api/tipos'
import type { Sessao } from '../dominio/keycloak'
import { codigoPedido, type IngressoPdf } from '../dominio/ingressoPdf'
import { lerReserva, salvarReserva, type ReservaPagamento } from '../dominio/reservaPagamento'
import { PaginaPagamento, type ServicosPagamento } from './PaginaPagamento'

const login: Sessao = { accessToken: 'tok', idToken: null, expiraEm: Date.now() + 60_000 }
const AGORA = new Date('2026-11-15T21:00:00.000Z').getTime()

const reserva: ReservaPagamento = {
  usuarioId: null,
  cinemaId: 'c1',
  filmeId: 'f1',
  sessaoId: 's1',
  reservaId: 'r1',
  filmeTitulo: 'Rocky',
  posterUrl: null,
  cinemaNome: 'Cine Centro',
  sala: 3,
  inicio: '2026-11-15T22:00:00.000Z',
  rotulos: ['A1', 'A2'],
  precoCentavos: 3000,
  taxaCentavos: 0,
  totalCentavos: 6000,
  expiraEm: new Date(AGORA + 600_000).toISOString(),
}

let relogio = AGORA

const CODIGO = 'CIN1.dxqSEJmBQqG4ghApOEcSkA.9pQ1kZ2mTr8xVbN4hLcE6yWq0dFjIuOa7sPgRtYnMzE'
const ingresso: Ingresso = { ingresso_id: 'i1', reserva_id: 'r1', codigo_qr: CODIGO, status: 'VALIDO', criado_em: '2026-11-15T21:01:00Z' }

/** Serviços que respondem após 2 s (tempo simulado), aprovando e emitindo o ingresso por padrão. */
function servicosCom(status: StatusPagamento | Error = 'PAGO', emitido: Ingresso | null = ingresso) {
  const depois = <T,>(valor: T | Error) =>
    new Promise<T>((resolver, rejeitar) => setTimeout(() => (valor instanceof Error ? rejeitar(valor) : resolver(valor)), 2000))
  return {
    pagar: vi.fn<ServicosPagamento['pagar']>(() => depois(status)),
    aguardarIngresso: vi.fn<ServicosPagamento['aguardarIngresso']>(() => depois(emitido)),
  }
}

function renderizar(
  sessao: Sessao | null = login,
  irParaLogin: (r: string) => void = () => undefined,
  gerarPdf: (i: IngressoPdf) => Promise<void> = () => Promise.resolve(),
  servicos: Partial<ServicosPagamento> = servicosCom(),
) {
  render(<PaginaPagamento cinemaId="c1" filmeId="f1" sessao={sessao} irParaLogin={irParaLogin} agora={() => relogio} gerarPdf={gerarPdf} servicos={servicos} />)
}

const preencher = async (numero = '4111111111111111') => {
  await userEvent.type(screen.getByLabelText('Número do cartão'), numero)
  await userEvent.type(screen.getByLabelText('Nome impresso no cartão'), 'Maria Souza')
  await userEvent.type(screen.getByLabelText('Validade (MM/AA)'), '1230')
  await userEvent.type(screen.getByLabelText('Código de segurança'), '123')
}

const avancar = (ms: number) =>
  act(async () => {
    relogio += ms
    await vi.advanceTimersByTimeAsync(ms)
  })

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true, now: AGORA })
  relogio = AGORA
})

afterEach(() => {
  vi.useRealTimers()
  window.history.replaceState(null, '', '/')
  sessionStorage.clear()
  localStorage.clear()
})

describe('PaginaPagamento — abertura', () => {
  it('mostra o resumo, a contagem e o formulário', () => {
    salvarReserva(reserva)
    renderizar()
    expect(screen.getByRole('heading', { level: 1, name: 'Pagamento' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Rocky' })).toBeInTheDocument()
    expect(screen.getByText('Assentos: A1, A2')).toBeInTheDocument()
    expect(screen.getByRole('timer')).toHaveTextContent('10:00')
    expect(screen.getByRole('button', { name: 'Pagar' })).toBeEnabled()
  })

  it('"Voltar" leva à seleção de assentos da sessão', async () => {
    salvarReserva(reserva)
    renderizar()
    await userEvent.click(screen.getByRole('link', { name: /Voltar aos assentos/ }))
    expect(window.location.pathname + window.location.search).toBe('/cinemas/c1/filmes/f1/comprar?sessao=s1')
  })

  it('sem reserva: avisa e oferece caminhos', () => {
    renderizar()
    expect(screen.getByRole('heading', { name: 'Nenhuma reserva em andamento' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Escolher assentos' })).toHaveAttribute('href', '/cinemas/c1/filmes/f1/comprar')
    expect(screen.getByRole('link', { name: 'Página inicial' })).toHaveAttribute('href', '/')
  })

  it('deslogado: redireciona ao login com retorno ao endereço atual', () => {
    window.history.replaceState(null, '', '/cinemas/c1/filmes/f1/pagamento')
    const irParaLogin = vi.fn()
    renderizar(null, irParaLogin)
    expect(irParaLogin).toHaveBeenCalledWith('/cinemas/c1/filmes/f1/pagamento')
    expect(screen.getByText('Redirecionando para o login…')).toBeInTheDocument()
  })
})

describe('PaginaPagamento — dono da reserva', () => {
  const token = (sub: string) => `x.${btoa(JSON.stringify({ sub }))}.y`

  it('mostra a reserva ao mesmo usuário e a esconde de outro', () => {
    salvarReserva({ ...reserva, usuarioId: 'u1' })
    renderizar({ ...login, accessToken: token('u1') })
    expect(screen.getByRole('heading', { name: 'Rocky' })).toBeInTheDocument()
    document.body.innerHTML = ''
    renderizar({ ...login, accessToken: token('u2') })
    expect(screen.getByRole('heading', { name: 'Nenhuma reserva em andamento' })).toBeInTheDocument()
  })
})

describe('PaginaPagamento — pagar', () => {
  it('em branco: erros e nada é processado', async () => {
    const servicos = servicosCom()
    salvarReserva(reserva)
    renderizar(login, undefined, undefined, servicos)
    await userEvent.click(screen.getByRole('button', { name: 'Pagar' }))
    expect(screen.getByText('Informe o número do cartão.')).toBeInTheDocument()
    expect(servicos.pagar).not.toHaveBeenCalled()
  })

  it('validade vencida mostra o erro do campo', async () => {
    salvarReserva(reserva)
    renderizar()
    await userEvent.type(screen.getByLabelText('Número do cartão'), '123')
    await userEvent.type(screen.getByLabelText('Nome impresso no cartão'), 'Maria Souza')
    await userEvent.type(screen.getByLabelText('Validade (MM/AA)'), '0120')
    await userEvent.type(screen.getByLabelText('Código de segurança'), '123')
    await userEvent.click(screen.getByRole('button', { name: 'Pagar' }))
    expect(screen.getByText('Cartão vencido.')).toBeInTheDocument()
  })

  it('aprovado: processando → aprovado, busca o ingresso da reserva e mostra o código', async () => {
    const servicos = servicosCom()
    salvarReserva(reserva)
    renderizar(login, undefined, undefined, servicos)
    await preencher()
    await userEvent.click(screen.getByRole('button', { name: 'Pagar' }))
    expect(screen.getByRole('button', { name: 'Processando…' })).toBeDisabled()
    expect(servicos.pagar).toHaveBeenCalledWith('r1', 'CARTAO_CREDITO', 'tok', expect.any(AbortSignal))
    await avancar(2000)
    expect(screen.getByRole('heading', { name: 'Pagamento aprovado' })).toBeInTheDocument()
    expect(screen.getByText('Emitindo seu ingresso…')).toBeInTheDocument()
    expect(lerReserva('c1', 'f1', null)).toBeNull()
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
    await avancar(2000)
    expect(servicos.aguardarIngresso).toHaveBeenCalledWith('r1', 'tok', expect.any(AbortSignal))
    expect(screen.getByText(CODIGO)).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('A1, A2')
    expect(screen.getByRole('link', { name: 'Voltar à página inicial' })).toHaveAttribute('href', '/')
  })

  it('ingresso ainda não emitido: avisa e permite consultar de novo', async () => {
    const servicos = servicosCom('PAGO', null)
    salvarReserva(reserva)
    renderizar(login, undefined, undefined, servicos)
    await preencher()
    await userEvent.click(screen.getByRole('button', { name: 'Pagar' }))
    await avancar(4000)
    expect(screen.getByText(/ainda não foi emitido/)).toBeInTheDocument()
    servicos.aguardarIngresso.mockImplementation(() => Promise.resolve(ingresso))
    await userEvent.click(screen.getByRole('button', { name: 'Consultar novamente' }))
    expect(await screen.findByText(CODIGO)).toBeInTheDocument()
    expect(servicos.pagar).toHaveBeenCalledTimes(1)
  })

  it('PIX: dispensa o cartão e envia a forma PIX', async () => {
    const servicos = servicosCom()
    salvarReserva(reserva)
    renderizar(login, undefined, undefined, servicos)
    await userEvent.click(screen.getByRole('radio', { name: 'PIX' }))
    expect(screen.queryByLabelText('Número do cartão')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Pagar com PIX' }))
    expect(screen.getByRole('button', { name: 'Processando…' })).toBeDisabled()
    expect(screen.getByRole('radio', { name: 'Cartão de crédito' })).toBeDisabled()
    expect(servicos.pagar).toHaveBeenCalledWith('r1', 'PIX', 'tok', expect.any(AbortSignal))
    await avancar(4000)
    expect(screen.getByText(CODIGO)).toBeInTheDocument()
  })

  it('recusado: avisa que os assentos foram liberados e leva à escolha de assentos', async () => {
    salvarReserva(reserva)
    renderizar(login, undefined, undefined, servicosCom('RECUSADO'))
    await preencher()
    await userEvent.click(screen.getByRole('button', { name: 'Pagar' }))
    await avancar(2000)
    expect(screen.getByRole('heading', { name: 'Pagamento recusado' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Escolher assentos' })).toHaveAttribute('href', '/cinemas/c1/filmes/f1/comprar')
    expect(screen.queryByRole('button', { name: 'Pagar' })).not.toBeInTheDocument()
    expect(lerReserva('c1', 'f1', null)).toBeNull()
  })

  it('pendente de verificação: avisa sem prometer o ingresso', async () => {
    salvarReserva(reserva)
    renderizar(login, undefined, undefined, servicosCom('PENDENTE_VERIFICACAO'))
    await preencher()
    await userEvent.click(screen.getByRole('button', { name: 'Pagar' }))
    await avancar(2000)
    expect(screen.getByRole('heading', { name: 'Pagamento em verificação' })).toBeInTheDocument()
  })

  it.each([
    ['CANCELADO pelo serviço', 'CANCELADO' as const],
    ['409 reserva expirada', new ReservaExpirada()],
  ])('%s: mostra "Reserva expirada"', async (_nome, desfecho) => {
    salvarReserva(reserva)
    renderizar(login, undefined, undefined, servicosCom(desfecho))
    await preencher()
    await userEvent.click(screen.getByRole('button', { name: 'Pagar' }))
    await avancar(2000)
    expect(screen.getByRole('heading', { name: 'Reserva expirada' })).toBeInTheDocument()
  })

  it('409 sessão cancelada: explica e oferece voltar', async () => {
    salvarReserva(reserva)
    renderizar(login, undefined, undefined, servicosCom(new SessaoCancelada()))
    await preencher()
    await userEvent.click(screen.getByRole('button', { name: 'Pagar' }))
    await avancar(2000)
    expect(screen.getByRole('heading', { name: 'Sessão cancelada' })).toBeInTheDocument()
    expect(screen.getByText('Esta sessão foi cancelada.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voltar à página inicial' })).toHaveAttribute('href', '/')
    expect(lerReserva('c1', 'f1', null)).toBeNull()
  })

  it('ESTORNADO: avisa que o valor foi estornado', async () => {
    salvarReserva(reserva)
    renderizar(login, undefined, undefined, servicosCom('ESTORNADO'))
    await preencher()
    await userEvent.click(screen.getByRole('button', { name: 'Pagar' }))
    await avancar(2000)
    expect(screen.getByRole('heading', { name: 'Sessão cancelada' })).toBeInTheDocument()
    expect(screen.getByText('Esta sessão foi cancelada e o valor foi estornado.')).toBeInTheDocument()
  })

  it('aprovado, mas o ingresso veio CANCELADO: avisa do estorno e não mostra o código', async () => {
    salvarReserva(reserva)
    renderizar(login, undefined, undefined, servicosCom('PAGO', { ...ingresso, status: 'CANCELADO' }))
    await preencher()
    await userEvent.click(screen.getByRole('button', { name: 'Pagar' }))
    await avancar(4000)
    expect(screen.getByText('Esta sessão foi cancelada e o valor foi estornado.')).toBeInTheDocument()
    expect(screen.queryByText(CODIGO)).not.toBeInTheDocument()
  })

  it.each([
    ['demora além do limite', 'PROCESSANDO' as const, 'Pagamento ainda em processamento'],
    ['falha do serviço', new Error('HTTP 500'), 'Não foi possível concluir o pagamento'],
  ])('%s: permite consultar de novo sem preencher o cartão', async (_nome, desfecho, titulo) => {
    const servicos = servicosCom(desfecho)
    salvarReserva(reserva)
    renderizar(login, undefined, undefined, servicos)
    await preencher()
    await userEvent.click(screen.getByRole('button', { name: 'Pagar' }))
    await avancar(2000)
    expect(screen.getByRole('heading', { name: titulo })).toBeInTheDocument()
    servicos.pagar.mockImplementation(() => Promise.resolve('PAGO'))
    await userEvent.click(screen.getByRole('button', { name: 'Consultar novamente' }))
    expect(await screen.findByRole('heading', { name: 'Pagamento aprovado' })).toBeInTheDocument()
    expect(servicos.pagar).toHaveBeenCalledTimes(2)
  })

  it('token recusado: limpa o login e volta a esta página depois de entrar', async () => {
    window.history.replaceState(null, '', '/cinemas/c1/filmes/f1/pagamento')
    const irParaLogin = vi.fn()
    salvarReserva(reserva)
    renderizar(login, irParaLogin, undefined, servicosCom(new NaoAutenticado()))
    await preencher()
    await userEvent.click(screen.getByRole('button', { name: 'Pagar' }))
    await avancar(2000)
    expect(irParaLogin).toHaveBeenCalledWith('/cinemas/c1/filmes/f1/pagamento')
    expect(lerReserva('c1', 'f1', null)).not.toBeNull()
  })

  it('duplo clique processa uma só vez', async () => {
    const servicos = servicosCom()
    salvarReserva(reserva)
    renderizar(login, undefined, undefined, servicos)
    await preencher()
    await userEvent.dblClick(screen.getByRole('button', { name: 'Pagar' }))
    await avancar(4000)
    expect(servicos.pagar).toHaveBeenCalledTimes(1)
    expect(screen.getAllByRole('heading', { name: 'Pagamento aprovado' })).toHaveLength(1)
  })

  it('não envia nem guarda dados de cartão e não escreve no console', async () => {
    const fetch = vi.fn((_url: string, _init?: RequestInit) => Promise.resolve(new Response('{}', { status: 500 })))
    vi.stubGlobal('fetch', fetch)
    const espioes = (['log', 'info', 'warn', 'error'] as const).map((m) => vi.spyOn(console, m))
    salvarReserva(reserva)
    // serviços reais (com fetch simulado): só a forma de pagamento pode sair daqui
    render(<PaginaPagamento cinemaId="c1" filmeId="f1" sessao={login} irParaLogin={() => undefined} agora={() => relogio} />)
    await preencher()
    await userEvent.click(screen.getByRole('button', { name: 'Pagar' }))
    await avancar(2000)
    expect(fetch).toHaveBeenCalled()
    const enviado = JSON.stringify(fetch.mock.calls)
    expect(enviado).toContain('CARTAO_CREDITO')
    for (const dado of ['4111', 'Maria', '12/30', '"123"']) expect(enviado).not.toContain(dado)
    const guardado = JSON.stringify({ ...sessionStorage }) + JSON.stringify({ ...localStorage })
    expect(guardado).not.toContain('4111')
    expect(guardado).not.toContain('Maria')
    for (const espiao of espioes) expect(espiao).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })
})

describe('PaginaPagamento — ingresso em PDF', () => {
  const BOTAO = { name: 'Baixar ingresso (PDF)' }

  async function aprovar(gerarPdf?: (i: IngressoPdf) => Promise<void>) {
    salvarReserva({ ...reserva, classificacao: '12' })
    renderizar(login, () => undefined, gerarPdf)
    expect(screen.queryByRole('button', BOTAO)).not.toBeInTheDocument()
    await preencher()
    await userEvent.click(screen.getByRole('button', { name: 'Pagar' }))
    await avancar(2000)
    expect(screen.queryByRole('button', BOTAO)).not.toBeInTheDocument()
    await avancar(2000)
  }

  it('o botão só existe com o ingresso emitido e entrega os dados do pedido e o código ao gerador', async () => {
    const gerarPdf = vi.fn<(i: IngressoPdf) => Promise<void>>(() => Promise.resolve())
    await aprovar(gerarPdf)
    await userEvent.click(screen.getByRole('button', BOTAO))
    expect(gerarPdf).toHaveBeenCalledTimes(1)
    const pdf = gerarPdf.mock.calls[0][0]
    expect(pdf.codigoPedido).toBe(codigoPedido(reserva))
    expect(pdf.codigoIngresso).toBe(CODIGO)
    expect(pdf.ingressos.map((i) => i.assento)).toEqual(['A1', 'A2'])
    expect(pdf.ingressos[0]).toMatchObject({ filme: 'Rocky', classificacao: '12', cinema: 'Cine Centro', sala: 'Sala 3' })
    expect(pdf.resumo.quantidade).toBe(2)
    expect(screen.getByRole('button', BOTAO)).toBeEnabled()
  })

  it('enquanto gera: botão desabilitado e ocupado; cliques repetidos não geram duas vezes', async () => {
    let concluir: () => void = () => undefined
    const gerarPdf = vi.fn<(i: IngressoPdf) => Promise<void>>(() => new Promise<void>((resolver) => (concluir = resolver)))
    await aprovar(gerarPdf)
    await userEvent.dblClick(screen.getByRole('button', BOTAO))
    const gerando = screen.getByRole('button', { name: 'Gerando PDF…' })
    expect(gerando).toBeDisabled()
    expect(gerando).toHaveAttribute('aria-busy', 'true')
    expect(gerarPdf).toHaveBeenCalledTimes(1)
    await act(async () => concluir())
    expect(screen.getByRole('button', BOTAO)).toBeEnabled()
  })

  it('falha: avisa, mantém a confirmação e permite tentar de novo', async () => {
    const gerarPdf = vi.fn().mockRejectedValueOnce(new Error('falhou')).mockResolvedValue(undefined)
    await aprovar(gerarPdf)
    await userEvent.click(screen.getByRole('button', BOTAO))
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível gerar o PDF')
    expect(screen.getByRole('heading', { name: 'Pagamento aprovado' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', BOTAO))
    expect(gerarPdf).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('PaginaPagamento — prazo', () => {
  it('a contagem diminui e, ao zerar, mostra "Reserva expirada" sem formulário', async () => {
    salvarReserva({ ...reserva, expiraEm: new Date(AGORA + 3000).toISOString() })
    renderizar()
    expect(screen.getByRole('timer')).toHaveTextContent('00:03')
    await avancar(1000)
    expect(screen.getByRole('timer')).toHaveTextContent('00:02')
    await avancar(2000)
    expect(screen.getByRole('heading', { name: 'Reserva expirada' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pagar' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Escolher assentos' })).toBeInTheDocument()
  })

  it('reserva já vencida ao abrir aparece como expirada e não chama o pagamento', () => {
    salvarReserva({ ...reserva, expiraEm: new Date(AGORA - 1000).toISOString() })
    const servicos = servicosCom()
    renderizar(login, undefined, undefined, servicos)
    expect(screen.getByRole('heading', { name: 'Reserva expirada' })).toBeInTheDocument()
    expect(servicos.pagar).not.toHaveBeenCalled()
  })

  it('o prazo vencer durante o processamento não interrompe: vale o desfecho do serviço', async () => {
    salvarReserva({ ...reserva, expiraEm: new Date(AGORA + 1500).toISOString() })
    renderizar()
    await preencher()
    await userEvent.click(screen.getByRole('button', { name: 'Pagar' }))
    await avancar(1000)
    expect(screen.getByRole('button', { name: 'Processando…' })).toBeInTheDocument()
    await avancar(1000)
    expect(screen.getByRole('heading', { name: 'Pagamento aprovado' })).toBeInTheDocument()
  })

  it('recarregar (nova montagem) com reserva válida mantém a página; após aprovado cai em "sem reserva"', async () => {
    salvarReserva(reserva)
    const { unmount } = render(<PaginaPagamento cinemaId="c1" filmeId="f1" sessao={login} irParaLogin={() => undefined} agora={() => relogio} servicos={servicosCom()} />)
    unmount()
    renderizar()
    expect(screen.getByRole('heading', { name: 'Rocky' })).toBeInTheDocument()
    await preencher()
    await userEvent.click(screen.getByRole('button', { name: 'Pagar' }))
    await avancar(4000)
    document.body.innerHTML = ''
    renderizar()
    expect(screen.getByRole('heading', { name: 'Nenhuma reserva em andamento' })).toBeInTheDocument()
  })
})
