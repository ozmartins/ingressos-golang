import { FalhaRequisicao, chamar, type Base } from './cliente'
import { erroDeFalha, mensagemDoErro } from './mensagens'
import type { Sessao } from './sessao'

// Login pela página nativa do Keycloak: Authorization Code + PKCE (S256).
// A senha é digitada só na página do Keycloak; o painel recebe apenas o code.

export const CLIENT_ID = 'cinema-app'
const CHAVE_ESTADO = 'oidc:estado'
const CHAVE_VERIFICADOR = 'oidc:verificador'
const CHAVE_RETORNO = 'oidc:retorno'

export interface Armazem {
  getItem(chave: string): string | null
  setItem(chave: string, valor: string): void
  removeItem(chave: string): void
}

export interface ConfigOidc {
  /** Endereço do Keycloak alcançável pelo navegador (para a tela de login). */
  urlKeycloak: string
  /** Para onde o Keycloak devolve o usuário após o login. */
  redirectUri: string
  armazem: Armazem
}

export interface ResultadoConclusao {
  ok: boolean
  mensagem: string
  sessao?: Sessao
}

function base64Url(bytes: Uint8Array): string {
  let binario = ''
  for (const b of bytes) binario += String.fromCharCode(b)
  return btoa(binario).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function aleatorio(): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(32)))
}

export async function desafioPkce(verificador: string): Promise<string> {
  const resumo = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verificador))
  return base64Url(new Uint8Array(resumo))
}

/**
 * Guarda state/verifier (e a rota para onde voltar) e devolve a URL da página de login
 * do Keycloak.
 */
export async function iniciarLogin(config: ConfigOidc, rotaDeRetorno = '/'): Promise<string> {
  const estado = aleatorio()
  const verificador = aleatorio()
  config.armazem.setItem(CHAVE_ESTADO, estado)
  config.armazem.setItem(CHAVE_VERIFICADOR, verificador)
  config.armazem.setItem(CHAVE_RETORNO, rotaDeRetorno)
  const consulta = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: 'code',
    scope: 'openid',
    redirect_uri: config.redirectUri,
    state: estado,
    code_challenge: await desafioPkce(verificador),
    code_challenge_method: 'S256',
  })
  return `${config.urlKeycloak}/realms/cinema/protocol/openid-connect/auth?${consulta.toString()}`
}

/** Rota guardada por `iniciarLogin` (e a remove). Só aceita caminhos internos. */
export function lerRotaDeRetorno(armazem: Armazem): string {
  const rota = armazem.getItem(CHAVE_RETORNO)
  armazem.removeItem(CHAVE_RETORNO)
  return rota !== null && rota.startsWith('/') && !rota.startsWith('//') ? rota : '/'
}

/** Há retorno do Keycloak na URL (?code=... ou ?error=...)? */
export function temRetorno(search: string): boolean {
  const p = new URLSearchParams(search)
  return p.has('state') && (p.has('code') || p.has('error'))
}

const recusa = (mensagem: string): ResultadoConclusao => ({ ok: false, mensagem })

/** Troca o code recebido por um access_token. Consome state/verifier. */
export async function concluirLogin(
  fetchFn: typeof fetch,
  base: Base,
  config: ConfigOidc,
  search: string,
): Promise<ResultadoConclusao> {
  const p = new URLSearchParams(search)
  const estadoEsperado = config.armazem.getItem(CHAVE_ESTADO)
  const verificador = config.armazem.getItem(CHAVE_VERIFICADOR)
  config.armazem.removeItem(CHAVE_ESTADO)
  config.armazem.removeItem(CHAVE_VERIFICADOR)

  if (estadoEsperado === null || verificador === null || p.get('state') !== estadoEsperado) {
    return recusa('Login recusado: estado inválido. Clique em Entrar para tentar de novo.')
  }
  const negado = p.get('error')
  if (negado !== null) {
    return recusa(`Login não concluído: ${p.get('error_description') ?? negado}`)
  }
  const code = p.get('code')
  if (code === null || code === '') {
    return recusa('Login recusado: resposta sem code.')
  }

  const corpo = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: CLIENT_ID,
    code,
    redirect_uri: config.redirectUri,
    code_verifier: verificador,
  })
  try {
    const resposta = await chamar(
      fetchFn,
      `${base.identidade}/realms/cinema/protocol/openid-connect/token`,
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: corpo.toString(),
      },
    )
    const token = resposta.status >= 200 && resposta.status < 300 ? extrairToken(resposta.texto) : null
    if (token === null) {
      return recusa(`Falha ao obter o token (${resposta.status}). Clique em Entrar para tentar de novo.`)
    }
    return { ok: true, mensagem: 'Autenticado. Operações de escrita liberadas.', sessao: { token } }
  } catch (e) {
    if (e instanceof FalhaRequisicao) return recusa(mensagemDoErro(erroDeFalha(e)))
    throw e
  }
}

function extrairToken(texto: string): string | null {
  try {
    const dados = JSON.parse(texto) as { access_token?: unknown }
    return typeof dados.access_token === 'string' && dados.access_token !== ''
      ? dados.access_token
      : null
  } catch {
    return null
  }
}
