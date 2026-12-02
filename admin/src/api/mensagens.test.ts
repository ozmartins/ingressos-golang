import { describe, expect, it } from 'vitest'
import { FalhaRequisicao } from './cliente'
import { erroDeFalha, erroDeResposta, mensagemDoErro } from './mensagens'

describe('erroDeResposta', () => {
  it('lê title, detail e errors por campo', () => {
    const e = erroDeResposta({
      status: 400,
      corpo: {
        title: 'Entrada inválida',
        detail: 'corrija',
        errors: [
          { campo: 'titulo', mensagem: 'obrigatório' },
          { mensagem: 'geral' },
        ],
      },
    })
    expect(e.titulo).toBe('Entrada inválida')
    expect(e.detalhe).toBe('corrija')
    expect(e.porCampo).toEqual({ titulo: 'obrigatório' })
    expect(e.geral).toEqual(['geral'])
  })

  it('usa títulos padrão para 401, 403 e 409 sem corpo', () => {
    expect(erroDeResposta({ status: 401, corpo: null }).titulo).toContain('entre novamente')
    expect(erroDeResposta({ status: 403, corpo: null }).titulo).toContain('permissão')
    expect(erroDeResposta({ status: 409, corpo: null }).titulo).toContain('Conflito')
  })

  it('corpo textual vira detalhe e nunca JSON cru', () => {
    const e = erroDeResposta({ status: 500, corpo: 'falhou' })
    expect(e.detalhe).toBe('falhou')
    expect(mensagemDoErro(e)).not.toContain('{')
  })

  it('erro de rede e timeout têm status 0', () => {
    expect(erroDeFalha(new FalhaRequisicao('rede'))).toMatchObject({ status: 0 })
    expect(erroDeFalha(new FalhaRequisicao('timeout')).titulo).toContain('Tempo esgotado')
  })
})
