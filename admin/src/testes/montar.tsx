import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { BASE_TESTE } from '../api/fakes'
import { ProvedorAvisos } from '../layout/Avisos'
import { ProvedorSessao } from '../sessao/ContextoSessao'
import { RotaRecurso } from '../telas/RotaRecurso'

export interface OpcoesMontagem {
  fetchFn: typeof fetch
  rota: string
  autenticada?: boolean
  extras?: ReactNode
}

const CONFIG = {
  urlKeycloak: 'http://keycloak:8081',
  redirectUri: 'http://localhost/',
  armazem: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
}

/** Monta as telas de recurso com provedores e rotas reais, dentro de um MemoryRouter. */
export function montarRotas(rotas: ReactNode, { fetchFn, rota, autenticada = false, extras }: OpcoesMontagem) {
  return render(
    <ProvedorSessao fetchFn={fetchFn} base={BASE_TESTE} config={CONFIG} tokenInicial={autenticada ? 'tok' : null}>
      <ProvedorAvisos>
        <MemoryRouter initialEntries={[rota]}>
          <Routes>
            <Route path=":recurso" element={<RotaRecurso />}>
              {rotas}
            </Route>
            <Route path="*" element={<p>fora</p>} />
          </Routes>
          {extras}
        </MemoryRouter>
      </ProvedorAvisos>
    </ProvedorSessao>,
  )
}

export interface ChamadaRegistrada {
  url: string
  metodo: string
  corpo: unknown
  autorizacao: string | null
}

/** fetch falso que decide a resposta por chamada e registra o que foi enviado. */
export function fetchRoteado(responder: (c: ChamadaRegistrada) => Response | Promise<Response>) {
  const chamadas: ChamadaRegistrada[] = []
  const fn = (async (url: RequestInfo | URL, init?: RequestInit) => {
    const h = (init?.headers ?? {}) as Record<string, string>
    const c: ChamadaRegistrada = {
      url: String(url),
      metodo: init?.method ?? 'GET',
      corpo: lerCorpo(init?.body),
      autorizacao: h.Authorization ?? null,
    }
    chamadas.push(c)
    return responder(c)
  }) as typeof fetch
  return { fn, chamadas }
}

function lerCorpo(corpo: BodyInit | null | undefined): unknown {
  if (typeof corpo !== 'string') return undefined
  try {
    return JSON.parse(corpo) as unknown
  } catch {
    return corpo
  }
}
