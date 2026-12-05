import { useEffect, useRef } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { concluirLogin, lerRotaDeRetorno, temRetorno } from '../api/oidc'
import { Carregando } from '../componentes/Estado'
import { useAvisos } from '../layout/Avisos'
import { useSessao } from './ContextoSessao'

/**
 * Rota `/`: conclui o login quando o Keycloak devolve `?code&state` (ou `?error`) e volta
 * à tela de origem; sem retorno, vai para o início do painel.
 */
export function RetornoLogin() {
  const { search } = useLocation()
  if (!temRetorno(search)) return <Navigate to="/filmes" replace />
  return <ConcluirLogin search={search} />
}

function ConcluirLogin({ search }: { search: string }) {
  const { ctx, base, config, definirToken } = useSessao()
  const { avisar } = useAvisos()
  const navegar = useNavigate()
  // O code só pode ser trocado uma vez (StrictMode executa o efeito duas vezes em dev).
  const iniciado = useRef(false)

  useEffect(() => {
    if (iniciado.current) return
    iniciado.current = true
    void concluirLogin(ctx.fetchFn, base, config, search).then((r) => {
      if (r.ok && r.sessao?.token) {
        definirToken(r.sessao.token, r.sessao.idToken ?? null)
        avisar('sucesso', r.mensagem)
      } else {
        avisar('erro', r.mensagem)
      }
      navegar(lerRotaDeRetorno(config.armazem), { replace: true })
    })
  }, [ctx.fetchFn, base, config, search, definirToken, avisar, navegar])

  return <Carregando texto="Concluindo o login…" />
}
