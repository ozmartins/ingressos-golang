export interface Sessao {
  token: string | null
  /** id_token do login, usado como `id_token_hint` ao sair do Keycloak. */
  idToken?: string | null
}

export const SEM_SESSAO: Sessao = { token: null }

/**
 * Nome exibível do usuário a partir do access_token. Só leitura do payload, para exibição;
 * a validação real do token é da API.
 */
export function nomeDoUsuario(token: string | null): string | null {
  if (token === null) return null
  const partes = token.split('.')
  if (partes.length < 2) return null
  try {
    const base64 = partes[1].replace(/-/g, '+').replace(/_/g, '/')
    const json = decodeURIComponent(
      Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')))
        .map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`)
        .join(''),
    )
    const dados = JSON.parse(json) as { preferred_username?: unknown; name?: unknown }
    for (const v of [dados.preferred_username, dados.name]) {
      if (typeof v === 'string' && v !== '') return v
    }
  } catch {
    return null
  }
  return null
}
