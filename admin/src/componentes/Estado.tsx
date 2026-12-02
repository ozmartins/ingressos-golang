import type { ReactNode } from 'react'
import type { ErroApi } from '../api/mensagens'
import { mensagemDoErro } from '../api/mensagens'

export function Carregando({ texto = 'Carregando…' }: { texto?: string }) {
  return (
    <div className="estado" role="status">
      <div className="carregando" aria-hidden="true" />
      <span>{texto}</span>
    </div>
  )
}

export function Vazio({ texto, acao }: { texto: string; acao?: ReactNode }) {
  return (
    <div className="estado">
      <p>{texto}</p>
      {acao}
    </div>
  )
}

export function ErroCarga({ erro, onTentarDeNovo }: { erro: ErroApi; onTentarDeNovo?: () => void }) {
  return (
    <div className="estado estado--erro" role="alert">
      <p>{mensagemDoErro(erro)}</p>
      {onTentarDeNovo && (
        <button type="button" className="botao" onClick={onTentarDeNovo}>
          Tentar de novo
        </button>
      )}
    </div>
  )
}
