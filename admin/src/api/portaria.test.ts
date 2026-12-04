import { describe, expect, it } from 'vitest'
import { FalhaRequisicao } from './cliente'
import { BASE_TESTE, fakeFetch, fetchQueFalha, respostaJson } from './fakes'
import { validarIngresso } from './portaria'

describe('validarIngresso', () => {
  it('posta o código com o token no serviço de notificação', async () => {
    const { fn, chamadas } = fakeFetch(() =>
      respostaJson(200, { valido: true, mensagem: 'Entrada autorizada.', ingresso_id: 'i1', utilizado_em: '2026-12-20T20:01:00Z' }),
    )
    const v = await validarIngresso(fn, BASE_TESTE, 'tok', 'CIN1.abc')
    expect(v).toEqual({ tipo: 'autorizado', mensagem: 'Entrada autorizada.', ingressoId: 'i1', utilizadoEm: '2026-12-20T20:01:00Z' })
    expect(chamadas[0].url).toBe('/notificacao/api/v1/ingressos/validar')
    expect(chamadas[0].init.method).toBe('POST')
    expect((chamadas[0].init.headers as Record<string, string>).Authorization).toBe('Bearer tok')
    expect(JSON.parse(chamadas[0].init.body as string)).toEqual({ codigo_qr: 'CIN1.abc' })
  })

  it.each([
    [409, { valido: false, mensagem: 'Ingresso já utilizado anteriormente.' }, { tipo: 'ja-utilizado', mensagem: 'Ingresso já utilizado anteriormente.' }],
    [404, { valido: false, mensagem: 'Ingresso não encontrado.' }, { tipo: 'desconhecido', mensagem: 'Ingresso não encontrado.' }],
    [401, { title: 'x' }, { tipo: 'nao-autenticado' }],
    [403, { title: 'x' }, { tipo: 'sem-permissao' }],
    [422, { title: 'x' }, { tipo: 'erro', status: 422 }],
    [503, { title: 'x' }, { tipo: 'erro', status: 503 }],
  ])('HTTP %i vira o veredito tipado', async (status, corpo, esperado) => {
    const { fn } = fakeFetch(() => respostaJson(status, corpo))
    expect(await validarIngresso(fn, BASE_TESTE, 't', 'c')).toEqual(esperado)
  })

  it('429 traz o Retry-After', async () => {
    const { fn } = fakeFetch(() => respostaJson(429, { title: 'x' }, { 'Retry-After': '3' }))
    expect(await validarIngresso(fn, BASE_TESTE, 't', 'c')).toEqual({ tipo: 'limite', segundos: 3 })
  })

  it('falha de rede vira FalhaRequisicao', async () => {
    await expect(validarIngresso(fetchQueFalha(), BASE_TESTE, 't', 'c')).rejects.toBeInstanceOf(FalhaRequisicao)
  })
})
