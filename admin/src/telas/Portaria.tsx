import { useRef, useState, type FormEvent } from 'react'
import { FalhaRequisicao } from '../api/cliente'
import { validarIngresso, type Veredito } from '../api/portaria'
import { useSessao } from '../sessao/ContextoSessao'

interface Registro {
  id: number
  codigo: string
  veredito: Veredito
  em: Date
}

type Painel = { tipo: 'vazio' } | { tipo: 'validando' } | { tipo: 'veredito'; veredito: Veredito } | { tipo: 'rede'; timeout: boolean }

/** Quantas validações recentes ficam visíveis (só nesta aba, em memória). */
const HISTORICO = 8

function resumo(v: Veredito): { classe: string; titulo: string; texto: string } {
  switch (v.tipo) {
    case 'autorizado':
      return { classe: 'veredito--ok', titulo: 'Entrada autorizada', texto: v.mensagem }
    case 'ja-utilizado':
      return { classe: 'veredito--recusa', titulo: 'Ingresso já utilizado', texto: v.mensagem }
    case 'desconhecido':
      return { classe: 'veredito--recusa', titulo: 'Ingresso inválido', texto: v.mensagem }
    case 'sem-permissao':
      return {
        classe: 'veredito--aviso',
        titulo: 'Sem permissão para validar',
        texto: 'Seu usuário não tem o papel portaria-validar. Entre com o usuário da portaria.',
      }
    case 'nao-autenticado':
      return { classe: 'veredito--aviso', titulo: 'Sessão expirada', texto: 'Entre de novo para continuar validando.' }
    case 'limite':
      return {
        classe: 'veredito--aviso',
        titulo: 'Muitas validações seguidas',
        texto: v.segundos ? `Aguarde ${v.segundos} s e tente de novo.` : 'Aguarde alguns instantes e tente de novo.',
      }
    case 'erro':
      return { classe: 'veredito--aviso', titulo: 'Não foi possível validar', texto: `O serviço respondeu HTTP ${v.status}.` }
  }
}

const abreviar = (codigo: string) => (codigo.length > 24 ? `${codigo.slice(0, 12)}…${codigo.slice(-8)}` : codigo)

/** Portaria: valida o código do ingresso e dá baixa na entrada (exige o papel `portaria-validar`). */
export function Portaria() {
  const { ctx, base, expirar, entrar } = useSessao()
  const [codigo, setCodigo] = useState('')
  const [painel, setPainel] = useState<Painel>({ tipo: 'vazio' })
  const [historico, setHistorico] = useState<Registro[]>([])
  const proximoId = useRef(1)
  const campo = useRef<HTMLInputElement>(null)

  async function validar(evento: FormEvent) {
    evento.preventDefault()
    const valor = codigo.trim()
    if (valor === '' || painel.tipo === 'validando' || ctx.token === null) return
    setPainel({ tipo: 'validando' })
    try {
      const veredito = await validarIngresso(ctx.fetchFn, base, ctx.token, valor)
      setPainel({ tipo: 'veredito', veredito })
      setHistorico((h) => [{ id: proximoId.current++, codigo: valor, veredito, em: new Date() }, ...h].slice(0, HISTORICO))
      if (veredito.tipo === 'nao-autenticado') {
        expirar()
        return
      }
      setCodigo('')
    } catch (erro) {
      setPainel({ tipo: 'rede', timeout: erro instanceof FalhaRequisicao && erro.tipo === 'timeout' })
    }
    campo.current?.focus()
  }

  const atual = painel.tipo === 'veredito' ? resumo(painel.veredito) : null

  return (
    <div className="pagina">
      <div className="pagina__topo">
        <h1>Portaria</h1>
      </div>
      <div className="cartao">
        <form className="portaria__form" onSubmit={(e) => void validar(e)}>
          <div className="campo">
            <label htmlFor="codigo-ingresso">Código do ingresso</label>
            <div className="portaria__linha">
              <input
              id="codigo-ingresso"
              ref={campo}
              type="text"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              autoFocus
              maxLength={255}
              placeholder="CIN1.…"
              />
              <button type="submit" className="botao botao--primario" disabled={codigo.trim() === '' || painel.tipo === 'validando'}>
                {painel.tipo === 'validando' ? 'Validando…' : 'Validar'}
              </button>
            </div>
            <span className="campo__ajuda">Cole ou leia o código do ingresso. Ao autorizar, o ingresso é marcado como utilizado.</span>
          </div>
        </form>
      </div>

      {atual && (
        <div className={`cartao veredito ${atual.classe}`} role="status">
          <h2>{atual.titulo}</h2>
          <p>{atual.texto}</p>
          {painel.tipo === 'veredito' && painel.veredito.tipo === 'nao-autenticado' && (
            <button type="button" className="botao botao--primario" onClick={() => void entrar('/portaria')}>
              Entrar
            </button>
          )}
        </div>
      )}
      {painel.tipo === 'rede' && (
        <div className="cartao veredito veredito--aviso" role="alert">
          <h2>Serviço indisponível</h2>
          <p>
            {painel.timeout
              ? 'O serviço de ingressos não respondeu a tempo.'
              : 'Não foi possível falar com o serviço de ingressos.'}{' '}
            O ingresso não foi validado; tente de novo.
          </p>
        </div>
      )}

      {historico.length > 0 && (
        <div className="cartao">
          <h2>Validações recentes</h2>
          <ul className="portaria__historico">
            {historico.map((r) => (
              <li key={r.id}>
                <span className={`etiqueta ${resumo(r.veredito).classe}`}>{resumo(r.veredito).titulo}</span>{' '}
                <code title={r.codigo}>{abreviar(r.codigo)}</code>{' '}
                <span className="campo__ajuda">{r.em.toLocaleTimeString('pt-BR')}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
