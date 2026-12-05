import { describe, expect, it } from 'vitest'
import { BASE_TESTE, fakeFetch, fetchQueFalha, respostaJson } from './fakes'
import {
  concluirLogin,
  desafioPkce,
  iniciarLogin,
  lerRotaDeRetorno,
  temRetorno,
  urlLogout,
  type Armazem,
  type ConfigOidc,
} from './oidc'

function armazemFake(): Armazem & { dados: Map<string, string> } {
  const dados = new Map<string, string>()
  return {
    dados,
    getItem: (k) => dados.get(k) ?? null,
    setItem: (k, v) => void dados.set(k, v),
    removeItem: (k) => void dados.delete(k),
  }
}

function config(): ConfigOidc & { armazem: ReturnType<typeof armazemFake> } {
  return { urlKeycloak: 'http://keycloak:8081', redirectUri: 'http://localhost:5173/', armazem: armazemFake() }
}

describe('desafioPkce', () => {
  it('calcula S256 conforme o exemplo da RFC 7636', async () => {
    expect(await desafioPkce('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    )
  })
})

describe('iniciarLogin', () => {
  it('monta a URL da página de login com PKCE e guarda state/verifier', async () => {
    const c = config()
    const url = new URL(await iniciarLogin(c))
    expect(url.origin + url.pathname).toBe('http://keycloak:8081/realms/cinema/protocol/openid-connect/auth')
    expect(url.searchParams.get('client_id')).toBe('cinema-app')
    expect(url.searchParams.get('response_type')).toBe('code')
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:5173/')
    expect(url.searchParams.get('code_challenge_method')).toBe('S256')
    expect(url.searchParams.get('state')).toBe(c.armazem.dados.get('oidc:estado'))
    const verificador = c.armazem.dados.get('oidc:verificador')!
    expect(url.searchParams.get('code_challenge')).toBe(await desafioPkce(verificador))
  })
})

describe('temRetorno', () => {
  it('detecta code+state ou error+state', () => {
    expect(temRetorno('?code=a&state=b')).toBe(true)
    expect(temRetorno('?error=access_denied&state=b')).toBe(true)
    expect(temRetorno('?code=a')).toBe(false)
    expect(temRetorno('')).toBe(false)
  })
})

describe('concluirLogin', () => {
  async function preparado() {
    const c = config()
    await iniciarLogin(c)
    return { c, estado: c.armazem.dados.get('oidc:estado')!, verificador: c.armazem.dados.get('oidc:verificador')! }
  }

  it('troca o code pelo token e limpa state/verifier', async () => {
    const { c, estado, verificador } = await preparado()
    const { fn, chamadas } = fakeFetch(() => respostaJson(200, { access_token: 'tok' }))
    const r = await concluirLogin(fn, BASE_TESTE, c, `?code=abc&state=${estado}`)
    expect(r.sessao).toEqual({ token: 'tok', idToken: null })
    expect(chamadas[0].url).toBe('/identidade/realms/cinema/protocol/openid-connect/token')
    const corpo = new URLSearchParams(String(chamadas[0].init.body))
    expect(corpo.get('grant_type')).toBe('authorization_code')
    expect(corpo.get('code')).toBe('abc')
    expect(corpo.get('code_verifier')).toBe(verificador)
    expect(corpo.get('redirect_uri')).toBe('http://localhost:5173/')
    expect([...c.armazem.dados.keys()]).toEqual(['oidc:retorno'])
    expect(r.ok).toBe(true)
    expect(r.mensagem).not.toContain('tok')
  })

  it('state diferente é recusado sem chamar o Keycloak', async () => {
    const { c } = await preparado()
    const { fn, chamadas } = fakeFetch(() => respostaJson(200, { access_token: 'tok' }))
    const r = await concluirLogin(fn, BASE_TESTE, c, '?code=abc&state=forjado')
    expect(r.sessao).toBeUndefined()
    expect(chamadas).toHaveLength(0)
    expect(r.ok).toBe(false)
  })

  it('sem state guardado é recusado', async () => {
    const { fn, chamadas } = fakeFetch(() => respostaJson(200, {}))
    const r = await concluirLogin(fn, BASE_TESTE, config(), '?code=abc&state=x')
    expect(r.sessao).toBeUndefined()
    expect(chamadas).toHaveLength(0)
  })

  it('erro devolvido pelo Keycloak vira mensagem', async () => {
    const { c, estado } = await preparado()
    const { fn } = fakeFetch(() => respostaJson(200, {}))
    const r = await concluirLogin(fn, BASE_TESTE, c, `?error=access_denied&state=${estado}`)
    expect(r.sessao).toBeUndefined()
    expect(r.mensagem).toContain('access_denied')
  })

  it('troca recusada (400) não gera sessão', async () => {
    const { c, estado } = await preparado()
    const { fn } = fakeFetch(() => respostaJson(400, { error: 'invalid_grant' }))
    const r = await concluirLogin(fn, BASE_TESTE, c, `?code=abc&state=${estado}`)
    expect(r.sessao).toBeUndefined()
    expect(r.mensagem).toContain('400')
  })

  it('falha de rede vira mensagem', async () => {
    const { c, estado } = await preparado()
    const r = await concluirLogin(fetchQueFalha(), BASE_TESTE, c, `?code=abc&state=${estado}`)
    expect(r.sessao).toBeUndefined()
    expect(r.ok).toBe(false)
  })
})

describe('login: id_token', () => {
  it('guarda o id_token devolvido pelo Keycloak', async () => {
    const c = config()
    await iniciarLogin(c)
    const estado = c.armazem.dados.get('oidc:estado')!
    const { fn } = fakeFetch(() => respostaJson(200, { access_token: 'tok', id_token: 'idt' }))
    const r = await concluirLogin(fn, BASE_TESTE, c, `?code=abc&state=${estado}`)
    expect(r.sessao).toEqual({ token: 'tok', idToken: 'idt' })
  })
})

describe('urlLogout', () => {
  it('aponta para o logout do realm, volta ao painel e manda o id_token_hint', () => {
    const url = new URL(urlLogout(config(), 'idt'))
    expect(`${url.origin}${url.pathname}`).toBe('http://keycloak:8081/realms/cinema/protocol/openid-connect/logout')
    expect(url.searchParams.get('client_id')).toBe('cinema-app')
    expect(url.searchParams.get('post_logout_redirect_uri')).toBe('http://localhost:5173/')
    expect(url.searchParams.get('id_token_hint')).toBe('idt')
  })

  it('sem id_token, omite o hint (o Keycloak pede confirmação)', () => {
    expect(new URL(urlLogout(config(), null)).searchParams.has('id_token_hint')).toBe(false)
  })
})

describe('rota de retorno', () => {
  it('guarda a rota atual no início do login e a devolve uma vez', async () => {
    const c = config()
    await iniciarLogin(c, '/salas/novo')
    expect(lerRotaDeRetorno(c.armazem)).toBe('/salas/novo')
    expect(lerRotaDeRetorno(c.armazem)).toBe('/')
  })

  it('rejeita rotas externas', async () => {
    const c = config()
    c.armazem.setItem('oidc:retorno', '//evil.example')
    expect(lerRotaDeRetorno(c.armazem)).toBe('/')
    c.armazem.setItem('oidc:retorno', 'https://evil.example')
    expect(lerRotaDeRetorno(c.armazem)).toBe('/')
  })
})
