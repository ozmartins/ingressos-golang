// Preparação global dos testes. Os testes de lógica rodam em `node`; os de componente
// usam `// @vitest-environment jsdom`. Nada aqui é feito sem DOM.
import { afterEach } from 'vitest'

if (typeof document !== 'undefined') {
  const { cleanup } = await import('@testing-library/react')
  await import('@testing-library/jest-dom/vitest')
  afterEach(() => {
    cleanup()
    // O painel guarda a sessão no sessionStorage; um teste não deve herdar a do outro.
    window.sessionStorage.clear()
  })

  // O jsdom não implementa showModal/close de <dialog>.
  const proto = HTMLDialogElement.prototype
  if (typeof proto.showModal !== 'function') {
    proto.showModal = function showModal(this: HTMLDialogElement) {
      this.setAttribute('open', '')
    }
    proto.close = function close(this: HTMLDialogElement) {
      this.removeAttribute('open')
      this.dispatchEvent(new Event('close'))
    }
  }
}
