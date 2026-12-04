/** Token ausente, expirado ou recusado: é preciso entrar de novo. */
export class NaoAutenticado extends Error {
  constructor() {
    super('Sessão de login expirada.')
    this.name = 'NaoAutenticado'
  }
}

/** Espera `ms` milissegundos; rejeita com `AbortError` se o sinal for abortado antes. */
export function esperar(ms: number, sinal?: AbortSignal): Promise<void> {
  return new Promise((resolver, rejeitar) => {
    if (sinal?.aborted) {
      rejeitar(new DOMException('Abortado', 'AbortError'))
      return
    }
    const id = setTimeout(() => {
      sinal?.removeEventListener('abort', aoAbortar)
      resolver()
    }, ms)
    function aoAbortar() {
      clearTimeout(id)
      rejeitar(new DOMException('Abortado', 'AbortError'))
    }
    sinal?.addEventListener('abort', aoAbortar, { once: true })
  })
}
