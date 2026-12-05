import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import type { Contexto } from '../api/catalogo'
import type { Base } from '../api/cliente'
import { iniciarLogin, urlLogout, type Armazem, type ConfigOidc } from '../api/oidc'
import { nomeDoUsuario } from '../api/sessao'

export interface ValorSessao {
  autenticada: boolean
  usuario: string | null
  /** Contexto pronto para as chamadas ao catálogo (inclui o token atual). */
  ctx: Contexto
  config: ConfigOidc
  base: Base
  /** Vai para a página de login do Keycloak; `rotaDeRetorno` é onde voltar depois. */
  entrar: (rotaDeRetorno?: string) => Promise<void>
  /** Descarta o token e encerra a sessão no Keycloak (volta ao painel deslogada). */
  sair: () => void
  /** Descarta o token (ex.: API respondeu 401), sem sair do Keycloak. */
  expirar: () => void
  /** Usado ao concluir o login; `idToken` permite sair do Keycloak sem confirmação. */
  definirToken: (token: string, idToken?: string | null) => void
}

const Ctx = createContext<ValorSessao | null>(null)

export interface PropsSessao {
  children: ReactNode
  fetchFn?: typeof fetch
  base?: Base
  config?: ConfigOidc
  /** Navega para uma URL externa (injetável em testes). */
  redirecionar?: (url: string) => void
  /** Começa autenticada (testes). */
  tokenInicial?: string | null
}

/** Chave do token guardado no armazém da aba: sobrevive ao F5 e some ao fechar a aba. */
export const CHAVE_SESSAO = 'admin:sessao'

interface Guardada {
  token: string
  idToken: string | null
}

function lerGuardada(armazem: Armazem): Guardada | null {
  try {
    const bruto = armazem.getItem(CHAVE_SESSAO)
    if (bruto === null) return null
    const v: unknown = JSON.parse(bruto)
    if (typeof v !== 'object' || v === null) return null
    const { token, idToken } = v as Record<string, unknown>
    if (typeof token !== 'string' || token === '') return null
    return { token, idToken: typeof idToken === 'string' ? idToken : null }
  } catch {
    return null
  }
}

const BASE_PADRAO: Base = { catalogo: '/catalogo', identidade: '/identidade', ingresso: '/ingresso' }

function configPadrao(): ConfigOidc {
  return {
    urlKeycloak: import.meta.env.VITE_KEYCLOAK_URL ?? 'http://keycloak:8081',
    redirectUri: `${window.location.origin}/`,
    armazem: window.sessionStorage,
  }
}

export function ProvedorSessao({
  children,
  fetchFn = (entrada, init) => fetch(entrada, init),
  base = BASE_PADRAO,
  config,
  redirecionar = (url) => window.location.assign(url),
  tokenInicial = null,
}: PropsSessao) {
  const configEfetiva = useMemo(() => config ?? configPadrao(), [config])
  const armazem = configEfetiva.armazem
  const [guardada] = useState(() => (tokenInicial === null ? lerGuardada(armazem) : null))
  const [token, setToken] = useState<string | null>(tokenInicial ?? guardada?.token ?? null)
  const [idToken, setIdToken] = useState<string | null>(guardada?.idToken ?? null)

  const entrar = useCallback(
    async (rotaDeRetorno = '/') => {
      redirecionar(await iniciarLogin(configEfetiva, rotaDeRetorno))
    },
    [configEfetiva, redirecionar],
  )
  const expirar = useCallback(() => {
    armazem.removeItem(CHAVE_SESSAO)
    setToken(null)
    setIdToken(null)
  }, [armazem])
  const sair = useCallback(() => {
    const url = urlLogout(configEfetiva, idToken)
    expirar()
    redirecionar(url)
  }, [configEfetiva, idToken, expirar, redirecionar])
  const definirToken = useCallback(
    (t: string, id: string | null = null) => {
      armazem.setItem(CHAVE_SESSAO, JSON.stringify({ token: t, idToken: id } satisfies Guardada))
      setToken(t)
      setIdToken(id)
    },
    [armazem],
  )

  const valor = useMemo<ValorSessao>(
    () => ({
      autenticada: token !== null,
      usuario: token === null ? null : (nomeDoUsuario(token) ?? 'Autenticado'),
      ctx: { fetchFn, base, token },
      config: configEfetiva,
      base,
      entrar,
      sair,
      expirar,
      definirToken,
    }),
    [token, fetchFn, base, configEfetiva, entrar, sair, expirar, definirToken],
  )
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

export function useSessao(): ValorSessao {
  const v = useContext(Ctx)
  if (v === null) throw new Error('useSessao fora de <ProvedorSessao>')
  return v
}
