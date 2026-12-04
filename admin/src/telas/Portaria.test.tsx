// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { BASE_TESTE, fetchQueFalha, respostaJson } from '../api/fakes'
import { ProvedorSessao, useSessao } from '../sessao/ContextoSessao'
import { fetchRoteado } from '../testes/montar'
import { Portaria } from './Portaria'

function Autenticada() {
  const { autenticada } = useSessao()
  return <p>{autenticada ? 'logado' : 'deslogado'}</p>
}

function montar(fn: typeof fetch) {
  render(
    <ProvedorSessao fetchFn={fn} base={BASE_TESTE} tokenInicial="tok" redirecionar={() => {}}>
      <Portaria />
      <Autenticada />
    </ProvedorSessao>,
  )
}

describe('Portaria', () => {
  it('autoriza, limpa o campo para o próximo e registra no histórico', async () => {
    const u = userEvent.setup()
    const { fn, chamadas } = fetchRoteado(() =>
      respostaJson(200, { valido: true, mensagem: 'Entrada autorizada.', ingresso_id: 'i1', utilizado_em: '2026-12-20T20:01:00Z' }),
    )
    montar(fn)
    const campo = screen.getByLabelText('Código do ingresso')
    expect(screen.getByRole('button', { name: 'Validar' })).toBeDisabled()
    await u.type(campo, '  CIN1.abc  ')
    await u.click(screen.getByRole('button', { name: 'Validar' }))
    expect(await screen.findByRole('heading', { name: 'Entrada autorizada' })).toBeInTheDocument()
    expect(chamadas[0]).toMatchObject({ url: '/notificacao/api/v1/ingressos/validar', corpo: { codigo_qr: 'CIN1.abc' }, autorizacao: 'Bearer tok' })
    expect(campo).toHaveValue('')
    expect(campo).toHaveFocus()
    expect(screen.getByRole('heading', { name: 'Validações recentes' })).toBeInTheDocument()
    expect(screen.getByText('CIN1.abc')).toBeInTheDocument()
  })

  it('recusa ingresso já utilizado e inválido com a mensagem do serviço', async () => {
    const u = userEvent.setup()
    let status = 409
    const { fn } = fetchRoteado(() =>
      respostaJson(status, { valido: false, mensagem: status === 409 ? 'Ingresso já utilizado anteriormente.' : 'Ingresso não encontrado.' }),
    )
    montar(fn)
    await u.type(screen.getByLabelText('Código do ingresso'), 'CIN1.usado{Enter}')
    expect(await screen.findByRole('heading', { name: 'Ingresso já utilizado' })).toBeInTheDocument()
    status = 404
    await u.type(screen.getByLabelText('Código do ingresso'), 'lixo{Enter}')
    expect(await screen.findByRole('heading', { name: 'Ingresso inválido' })).toBeInTheDocument()
    expect(screen.getByText('Ingresso não encontrado.')).toBeInTheDocument()
  })

  it('403: explica que falta o papel da portaria', async () => {
    const u = userEvent.setup()
    montar(fetchRoteado(() => respostaJson(403, { title: 'Acesso negado' })).fn)
    await u.type(screen.getByLabelText('Código do ingresso'), 'CIN1.x{Enter}')
    expect(await screen.findByText(/não tem o papel portaria-validar/)).toBeInTheDocument()
    expect(screen.getByText('logado')).toBeInTheDocument()
  })

  it('401: encerra a sessão e mantém o código para tentar de novo', async () => {
    const u = userEvent.setup()
    montar(fetchRoteado(() => respostaJson(401, { title: 'x' })).fn)
    await u.type(screen.getByLabelText('Código do ingresso'), 'CIN1.x{Enter}')
    expect(await screen.findByRole('heading', { name: 'Sessão expirada' })).toBeInTheDocument()
    expect(screen.getByText('deslogado')).toBeInTheDocument()
    expect(screen.getByLabelText('Código do ingresso')).toHaveValue('CIN1.x')
  })

  it('falha de rede: avisa que o ingresso não foi validado e mantém o código', async () => {
    const u = userEvent.setup()
    montar(fetchQueFalha())
    await u.type(screen.getByLabelText('Código do ingresso'), 'CIN1.x{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('O ingresso não foi validado')
    expect(screen.getByLabelText('Código do ingresso')).toHaveValue('CIN1.x')
  })
})
