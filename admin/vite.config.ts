import react from '@vitejs/plugin-react'
import type { ProxyOptions } from 'vite'
import { defineConfig } from 'vitest/config'

// Os serviços não enviam cabeçalhos CORS; o navegador acessa os serviços pelo
// proxy do Vite, na mesma origem da página.
const proxyServicos: Record<string, ProxyOptions> = {
  '/catalogo': {
    target: 'http://localhost:8082',
    changeOrigin: true,
    rewrite: (caminho) => caminho.replace(/^\/catalogo/, ''),
  },
  // Portaria: validação de ingressos no serviço de notificação.
  '/notificacao': {
    target: 'http://localhost:8084',
    changeOrigin: true,
    rewrite: (caminho) => caminho.replace(/^\/notificacao/, ''),
  },
  '/identidade': {
    target: 'http://localhost:8081',
    changeOrigin: true,
    rewrite: (caminho) => caminho.replace(/^\/identidade/, ''),
  },
}

export default defineConfig({
  plugins: [react()],
  server: { proxy: proxyServicos },
  preview: { proxy: proxyServicos },
  test: {
    environment: 'node',
    setupFiles: ['./src/testes/preparar.ts'],
  },
})
