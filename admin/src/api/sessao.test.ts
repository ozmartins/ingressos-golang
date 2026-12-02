import { describe, expect, it } from 'vitest'
import { SEM_SESSAO, nomeDoUsuario } from './sessao'

function tokenCom(payload: unknown): string {
  const b64 = (x: unknown) =>
    btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(x))))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')
  return `${b64({ alg: 'none' })}.${b64(payload)}.assinatura`
}

describe('nomeDoUsuario', () => {
  it('usa preferred_username', () => {
    expect(nomeDoUsuario(tokenCom({ preferred_username: 'ufsc' }))).toBe('ufsc')
  })

  it('cai para name e aceita acentos', () => {
    expect(nomeDoUsuario(tokenCom({ name: 'José da Silva' }))).toBe('José da Silva')
  })

  it('token ausente, malformado ou sem nome devolve null', () => {
    expect(nomeDoUsuario(null)).toBeNull()
    expect(nomeDoUsuario('xyz')).toBeNull()
    expect(nomeDoUsuario('a.!!!.c')).toBeNull()
    expect(nomeDoUsuario(tokenCom({ sub: '1' }))).toBeNull()
  })
})

describe('SEM_SESSAO', () => {
  it('não tem token', () => {
    expect(SEM_SESSAO.token).toBeNull()
  })
})
