import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import type { OpcaoFiltro, Relacionado } from '../api/recursos'
import { useRelacionados, useRotuloDoValor } from './useRelacionados'

/** A partir desta distância (px) do fim da lista, a próxima página é pedida. */
const MARGEM_FIM = 48

interface Props {
  id: string
  relacionado: Relacionado
  valor: string
  onMudar: (valor: string) => void
  /** Texto da opção vazia: "Selecione" nos formulários, "Todos" nos filtros. */
  rotuloVazio: string
  /** Parâmetros extras da listagem (ex.: `{ cinema_id }`); `null` = ainda não dá para listar. */
  filtro?: Record<string, string> | null
  /** Mostrado no lugar da lista enquanto `filtro` for `null` (ex.: "Escolha o cinema primeiro"). */
  aguardando?: string
  invalido?: boolean
  descritoPor?: string
  /** Recebe o texto do campo de UUID usado se a listagem falhar (padrão: `onMudar`). */
  onMudarTexto?: (valor: string) => void
}

/**
 * Lista de escolha de um recurso relacionado com rolagem infinita: carrega a
 * primeira página e pede a próxima ao rolar até perto do fim (ou ao descer com
 * o teclado). Substitui o `<select>` nativo, que não avisa quando chega ao fim.
 * Se a listagem falhar, cai para um campo de texto (UUID).
 */
export function SeletorRelacionado({
  id,
  relacionado,
  valor,
  onMudar,
  rotuloVazio,
  filtro = {},
  aguardando,
  invalido = false,
  descritoPor,
  onMudarTexto,
}: Props) {
  const { estado, carregarMais } = useRelacionados(relacionado, filtro)
  const [aberto, setAberto] = useState(false)
  const [ativo, setAtivo] = useState(0)
  const raiz = useRef<HTMLDivElement>(null)
  const lista = useRef<HTMLUListElement>(null)
  const botao = useRef<HTMLButtonElement>(null)
  const idLista = `${id}-lista`
  const prefixoOpcao = useId()

  const opcoes: OpcaoFiltro[] = [{ valor: '', rotulo: rotuloVazio }, ...(estado.fase === 'ok' ? estado.opcoes : [])]
  const conhecido = valor === '' ? rotuloVazio : opcoes.find((o) => o.valor === valor)?.rotulo
  const rotuloAtual = useRotuloDoValor(relacionado, valor, conhecido) ?? valor
  const temMais = estado.fase === 'ok' && estado.temMais
  const carregandoMais = estado.fase === 'ok' && estado.carregandoMais
  const esperando = filtro === null

  // Fecha ao clicar fora.
  useEffect(() => {
    if (!aberto) return
    const fora = (e: MouseEvent) => {
      if (raiz.current !== null && !raiz.current.contains(e.target as Node)) setAberto(false)
    }
    document.addEventListener('mousedown', fora)
    return () => document.removeEventListener('mousedown', fora)
  }, [aberto])

  // Com a lista aberta: pede mais quando o fim está à vista (inclusive se a página não enche a lista).
  useEffect(() => {
    if (aberto) conferirFim()
  })

  // Mantém a opção ativa visível ao navegar pelo teclado.
  useEffect(() => {
    if (!aberto) return
    const el = document.getElementById(`${prefixoOpcao}-${ativo}`)
    if (typeof el?.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' })
  }, [aberto, ativo, prefixoOpcao])

  function conferirFim() {
    const el = lista.current
    if (el === null || !temMais || carregandoMais) return
    if (el.scrollHeight - el.scrollTop - el.clientHeight <= MARGEM_FIM) carregarMais()
  }

  function abrir() {
    const i = opcoes.findIndex((o) => o.valor === valor)
    setAtivo(i < 0 ? 0 : i)
    setAberto(true)
  }

  // Foca a lista ao abrir, para o teclado navegar nela.
  useEffect(() => {
    if (aberto) lista.current?.focus()
  }, [aberto])

  function escolher(v: string) {
    onMudar(v)
    setAberto(false)
    botao.current?.focus()
  }

  function teclaNaLista(e: KeyboardEvent<HTMLUListElement>) {
    const ultimo = opcoes.length - 1
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        setAtivo((a) => Math.min(a + 1, ultimo))
        if (ativo >= ultimo - 5) carregarMais()
        break
      case 'ArrowUp':
        e.preventDefault()
        setAtivo((a) => Math.max(a - 1, 0))
        break
      case 'Home':
        e.preventDefault()
        setAtivo(0)
        break
      case 'End':
        e.preventDefault()
        setAtivo(ultimo)
        carregarMais()
        break
      case 'Enter':
      case ' ':
        e.preventDefault()
        if (opcoes[ativo] !== undefined) escolher(opcoes[ativo].valor)
        break
      case 'Escape':
        e.preventDefault()
        setAberto(false)
        botao.current?.focus()
        break
      case 'Tab':
        setAberto(false)
        break
    }
  }

  function teclaNoBotao(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      abrir()
    }
  }

  if (estado.fase === 'erro') {
    return (
      <input
        type="text"
        id={id}
        value={valor}
        placeholder="Id (UUID)"
        aria-invalid={invalido}
        aria-describedby={descritoPor}
        onChange={(e) => (onMudarTexto ?? onMudar)(e.target.value)}
      />
    )
  }

  const carregando = estado.fase === 'carregando'
  return (
    <div className="seletor" ref={raiz}>
      <button
        ref={botao}
        type="button"
        id={id}
        className="seletor__botao"
        aria-haspopup="listbox"
        aria-expanded={aberto}
        aria-controls={aberto ? idLista : undefined}
        aria-invalid={invalido}
        aria-describedby={descritoPor}
        disabled={carregando || esperando}
        onClick={() => (aberto ? setAberto(false) : abrir())}
        onKeyDown={teclaNoBotao}
      >
        <span className={valor === '' ? 'seletor__vazio' : undefined}>
          {esperando ? (aguardando ?? rotuloVazio) : carregando ? 'Carregando…' : rotuloAtual}
        </span>
      </button>
      {aberto && (
        <ul
          ref={lista}
          id={idLista}
          role="listbox"
          className="seletor__lista"
          tabIndex={-1}
          aria-labelledby={id}
          aria-activedescendant={`${prefixoOpcao}-${ativo}`}
          aria-busy={carregandoMais}
          onScroll={conferirFim}
          onKeyDown={teclaNaLista}
        >
          {opcoes.map((o, i) => (
            <li
              key={o.valor === '' ? '__vazio' : o.valor}
              id={`${prefixoOpcao}-${i}`}
              role="option"
              aria-selected={o.valor === valor}
              className={`seletor__opcao${i === ativo ? ' seletor__opcao--ativa' : ''}${o.valor === '' ? ' seletor__vazio' : ''}`}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setAtivo(i)}
              onClick={() => escolher(o.valor)}
            >
              {o.rotulo}
            </li>
          ))}
          {(carregandoMais || temMais) && (
            <li role="presentation" className="seletor__status">
              Carregando mais…
            </li>
          )}
          {!temMais && opcoes.length === 1 && (
            <li role="presentation" className="seletor__status">
              Nenhum item
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
