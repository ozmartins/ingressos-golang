import { useEffect, useRef, useState } from 'react'
import { NaoAutenticado } from '../api/http'
import { aguardarIngresso } from '../api/notificacao'
import { pagarReserva, ReservaExpirada, SessaoCancelada } from '../api/pagamento'
import type { FormaPagamento, Ingresso, StatusPagamento } from '../api/tipos'
import { montarIngressos, type IngressoPdf } from '../dominio/ingressoPdf'
import { idDoUsuario, limparSessao, type Sessao } from '../dominio/keycloak'
import { limparReserva, lerReserva, segundosRestantes, type ReservaPagamento } from '../dominio/reservaPagamento'
import { CAMINHO_MEUS_INGRESSOS, caminhoCompra } from '../dominio/rotas'
import { irParaLogin, useGuardaLogin } from '../hooks/useGuardaLogin'
import { interceptarClique, navegar } from '../hooks/useRota'
import { baixarIngressoPdf } from '../infra/gerarPdf'
import { FormularioCartao } from './FormularioCartao'
import { ResumoReserva } from './ResumoReserva'

/** Chamadas aos serviços de pagamento e notificação; injetáveis para testes. */
export interface ServicosPagamento {
  /** Escolhe a forma e acompanha a cobrança até um desfecho (ou até desistir de esperar). */
  pagar: (reservaId: string, forma: FormaPagamento, token: string, sinal: AbortSignal) => Promise<StatusPagamento>
  /** Espera a notificação emitir o ingresso da reserva; `null` se não aparecer a tempo. */
  aguardarIngresso: (reservaId: string, token: string, sinal: AbortSignal) => Promise<Ingresso | null>
}

const PADRAO: ServicosPagamento = {
  pagar: (reservaId, forma, token, sinal) => pagarReserva(reservaId, forma, token, { sinal }),
  aguardarIngresso: (reservaId, token, sinal) => aguardarIngresso(reservaId, token, { sinal }),
}

interface Props {
  cinemaId: string
  filmeId: string
  /** Sessão de login; `null` redireciona ao login. */
  sessao: Sessao | null
  /** Injetáveis para testes. */
  irParaLogin?: (retorno: string) => void
  agora?: () => number
  /** Gera e baixa o PDF do ingresso (por padrão, `baixarIngressoPdf`). */
  gerarPdf?: (ingresso: IngressoPdf) => Promise<void>
  servicos?: Partial<ServicosPagamento>
}

type EstadoIngresso = { estado: 'aguardando' } | { estado: 'emitido'; ingresso: Ingresso } | { estado: 'atrasado' }

type Estado =
  | { fase: 'ocioso' }
  | { fase: 'processando' }
  | { fase: 'aprovado'; ingresso: EstadoIngresso }
  | { fase: 'recusado' }
  /** O serviço de pagamento cancelou a transação: o prazo da reserva venceu. */
  | { fase: 'cancelado' }
  /** O adquirente não confirmou nem recusou a tempo. */
  | { fase: 'verificacao' }
  /** A sessão foi cancelada; `estornado` quando o pagamento já tinha sido feito e foi devolvido. */
  | { fase: 'sessao-cancelada'; estornado: boolean }
  /** Ainda processando depois de esperar o máximo; dá para consultar de novo. */
  | { fase: 'demorado' }
  | { fase: 'erro' }

const link = (href: string, texto: string, className?: string) => (
  <a className={className} href={href} onClick={(e) => interceptarClique(e, () => navegar(href))}>
    {texto}
  </a>
)

const abortado = (erro: unknown) => erro instanceof DOMException && erro.name === 'AbortError'

/**
 * Pagamento com cartão ou PIX: exige login e uma reserva em andamento. A forma de pagamento vai ao serviço
 * de pagamento, que cobra num adquirente simulado; aprovado, o ingresso emitido pela notificação é
 * buscado e entra no PDF. Nenhum dado de cartão sai daqui.
 */
export function PaginaPagamento({ cinemaId, filmeId, sessao, irParaLogin: ir = irParaLogin, agora = Date.now, gerarPdf = baixarIngressoPdf, servicos }: Props) {
  const s = { ...PADRAO, ...servicos }
  const exigeLogin = useGuardaLogin(sessao, ir)
  const [reserva] = useState<ReservaPagamento | null>(() => lerReserva(cinemaId, filmeId, idDoUsuario(sessao?.accessToken ?? null)))
  const [estado, setEstado] = useState<Estado>({ fase: 'ocioso' })
  const [forma, setForma] = useState<FormaPagamento>('CARTAO_CREDITO')
  const [pdf, setPdf] = useState<'ocioso' | 'gerando' | 'erro'>('ocioso')
  const gerandoPdf = useRef(false)
  const emAndamento = useRef(false)
  const [restante, setRestante] = useState(() => (reserva ? segundosRestantes(reserva.expiraEm, agora()) : 0))
  const agoraRef = useRef(agora)
  const controle = useRef<AbortController | null>(null)

  useEffect(() => {
    agoraRef.current = agora
  })

  // Contagem regressiva do prazo da reserva, enquanto o desfecho não é conhecido.
  const contando = reserva !== null && ['ocioso', 'processando', 'demorado', 'erro'].includes(estado.fase)
  useEffect(() => {
    if (!contando) return
    const id = setInterval(() => setRestante(segundosRestantes(reserva.expiraEm, agoraRef.current())), 1000)
    return () => clearInterval(id)
  }, [contando, reserva])

  useEffect(() => () => controle.current?.abort(), [])

  if (exigeLogin || sessao === null) {
    return (
      <div className="pagina">
        <p className="estado" role="status">
          Redirecionando para o login…
        </p>
      </div>
    )
  }

  if (reserva === null) {
    return (
      <div className="pagina">
        <div className="estado" role="alert">
          <h1>Nenhuma reserva em andamento</h1>
          <p>Escolha seus assentos para poder pagar.</p>
          <p>
            {link(caminhoCompra(cinemaId, filmeId), 'Escolher assentos')} · {link('/', 'Página inicial')}
          </p>
        </div>
      </div>
    )
  }

  const token = sessao.accessToken
  const expirada = estado.fase === 'cancelado' || (estado.fase === 'ocioso' && restante <= 0)
  const voltar = caminhoCompra(cinemaId, filmeId, reserva.sessaoId)

  function sessaoExpirou() {
    limparSessao()
    ir(window.location.pathname + window.location.search)
  }

  async function buscarIngresso(r: ReservaPagamento, sinal: AbortSignal) {
    setEstado({ fase: 'aprovado', ingresso: { estado: 'aguardando' } })
    try {
      const ingresso = await s.aguardarIngresso(r.reservaId, token, sinal)
      if (ingresso?.status === 'CANCELADO') {
        setEstado({ fase: 'sessao-cancelada', estornado: true })
        return
      }
      setEstado({ fase: 'aprovado', ingresso: ingresso ? { estado: 'emitido', ingresso } : { estado: 'atrasado' } })
    } catch (erro) {
      if (abortado(erro)) return
      setEstado({ fase: 'aprovado', ingresso: { estado: 'atrasado' } })
    }
  }

  async function acompanhar() {
    if (!reserva || emAndamento.current) return
    emAndamento.current = true
    controle.current?.abort()
    const c = new AbortController()
    controle.current = c
    setEstado({ fase: 'processando' })
    try {
      const status = await s.pagar(reserva.reservaId, forma, token, c.signal)
      switch (status) {
        case 'PAGO':
          limparReserva()
          await buscarIngresso(reserva, c.signal)
          break
        case 'RECUSADO':
          limparReserva()
          setEstado({ fase: 'recusado' })
          break
        case 'CANCELADO':
          limparReserva()
          setRestante(0)
          setEstado({ fase: 'cancelado' })
          break
        case 'PENDENTE_VERIFICACAO':
          limparReserva()
          setEstado({ fase: 'verificacao' })
          break
        case 'ESTORNADO':
          limparReserva()
          setEstado({ fase: 'sessao-cancelada', estornado: true })
          break
        default:
          setEstado({ fase: 'demorado' })
      }
    } catch (erro) {
      if (abortado(erro)) return
      if (erro instanceof SessaoCancelada) {
        limparReserva()
        setEstado({ fase: 'sessao-cancelada', estornado: false })
      } else if (erro instanceof ReservaExpirada) {
        limparReserva()
        setRestante(0)
        setEstado({ fase: 'cancelado' })
      } else if (erro instanceof NaoAutenticado) {
        setEstado({ fase: 'ocioso' })
        sessaoExpirou()
      } else {
        setEstado({ fase: 'erro' })
      }
    } finally {
      emAndamento.current = false
    }
  }

  function pagar() {
    if (!reserva || estado.fase !== 'ocioso') return
    if (segundosRestantes(reserva.expiraEm, agoraRef.current()) <= 0) {
      setRestante(0)
      return
    }
    void acompanhar()
  }

  function consultarIngresso() {
    if (!reserva || emAndamento.current) return
    emAndamento.current = true
    controle.current?.abort()
    const c = new AbortController()
    controle.current = c
    void buscarIngresso(reserva, c.signal).finally(() => {
      emAndamento.current = false
    })
  }

  async function baixarPdf(codigo: string) {
    if (!reserva || gerandoPdf.current) return
    gerandoPdf.current = true
    setPdf('gerando')
    try {
      await gerarPdf(montarIngressos(reserva, codigo))
      setPdf('ocioso')
    } catch {
      setPdf('erro')
    } finally {
      gerandoPdf.current = false
    }
  }

  function conteudo() {
    if (estado.fase === 'aprovado') {
      const { ingresso } = estado
      return (
        <div className="estado reserva-confirmada" role="status">
          <h2>Pagamento aprovado</h2>
          <p>Assentos {reserva!.rotulos.join(', ')} confirmados.</p>
          {ingresso.estado === 'aguardando' ? (
            <p aria-busy="true">Emitindo seu ingresso…</p>
          ) : ingresso.estado === 'atrasado' ? (
            <>
              <p>O ingresso ainda não foi emitido. Ele fica disponível assim que o serviço de notificação o gerar.</p>
              <p>
                <button type="button" onClick={consultarIngresso}>
                  Consultar novamente
                </button>
              </p>
            </>
          ) : (
            <>
              <p>Apresente este código na portaria (vale para todos os assentos do pedido):</p>
              <p>
                <code className="codigo-ingresso">{ingresso.ingresso.codigo_qr}</code>
              </p>
              <p>
                <button
                  type="button"
                  className="botao-comprar"
                  onClick={() => void baixarPdf(ingresso.ingresso.codigo_qr)}
                  disabled={pdf === 'gerando'}
                  aria-busy={pdf === 'gerando'}
                >
                  {pdf === 'gerando' ? 'Gerando PDF…' : 'Baixar ingresso (PDF)'}
                </button>
              </p>
              {pdf === 'erro' ? (
                <p className="estado-erro" role="alert">
                  Não foi possível gerar o PDF. Tente novamente.
                </p>
              ) : null}
            </>
          )}
          <p>
            {link(CAMINHO_MEUS_INGRESSOS, 'Ver meus ingressos')} · {link('/', 'Voltar à página inicial')}
          </p>
        </div>
      )
    }
    if (estado.fase === 'sessao-cancelada') {
      return (
        <div className="estado estado-erro" role="alert">
          <h2>Sessão cancelada</h2>
          <p>{estado.estornado ? 'Esta sessão foi cancelada e o valor foi estornado.' : 'Esta sessão foi cancelada.'}</p>
          <p>{link('/', 'Voltar à página inicial')}</p>
        </div>
      )
    }
    if (expirada) {
      return (
        <div className="estado estado-erro" role="alert">
          <h2>Reserva expirada</h2>
          <p>O prazo da reserva terminou e os assentos foram liberados.</p>
          <p>{link(caminhoCompra(cinemaId, filmeId), 'Escolher assentos')}</p>
        </div>
      )
    }
    if (estado.fase === 'recusado') {
      return (
        <div className="estado estado-erro" role="alert">
          <h2>Pagamento recusado</h2>
          <p>O pagamento foi recusado e os assentos foram liberados. Escolha os assentos de novo para tentar outra vez.</p>
          <p>{link(caminhoCompra(cinemaId, filmeId), 'Escolher assentos')}</p>
        </div>
      )
    }
    if (estado.fase === 'verificacao') {
      return (
        <div className="estado" role="status">
          <h2>Pagamento em verificação</h2>
          <p>A operadora não confirmou a cobrança a tempo. Se ela for aprovada, o ingresso será emitido e enviado a você.</p>
          <p>{link('/', 'Voltar à página inicial')}</p>
        </div>
      )
    }
    if (estado.fase === 'demorado' || estado.fase === 'erro') {
      return (
        <div className="estado estado-erro" role="alert">
          <h2>{estado.fase === 'demorado' ? 'Pagamento ainda em processamento' : 'Não foi possível concluir o pagamento'}</h2>
          <p>
            {estado.fase === 'demorado'
              ? 'A cobrança está demorando mais que o normal.'
              : 'Houve uma falha ao falar com o serviço de pagamento.'}{' '}
            Consulte de novo em instantes; a forma de pagamento escolhida não é cobrada duas vezes.
          </p>
          <button type="button" onClick={() => void acompanhar()}>
            Consultar novamente
          </button>
        </div>
      )
    }
    const processando = estado.fase === 'processando'
    return (
      <>
        <fieldset className="escolha-forma" disabled={processando}>
          <legend>Forma de pagamento</legend>
          {(
            [
              ['CARTAO_CREDITO', 'Cartão de crédito'],
              ['PIX', 'PIX'],
            ] as const
          ).map(([valor, rotulo]) => (
            <label key={valor}>
              <input type="radio" name="forma" value={valor} checked={forma === valor} onChange={() => setForma(valor)} /> {rotulo}
            </label>
          ))}
        </fieldset>
        {forma === 'PIX' ? (
          <div className="formulario-cartao">
            <h2>Pagamento com PIX</h2>
            <p className="aviso-simulacao">
              Simulação acadêmica: não há QR Code nem transferência. Ao confirmar, o adquirente simulado decide o desfecho pelos centavos do total
              (,13 ou ,66 são recusados).
            </p>
            <button type="button" className="botao-comprar" onClick={pagar} disabled={processando}>
              {processando ? 'Processando…' : 'Pagar com PIX'}
            </button>
          </div>
        ) : (
          <FormularioCartao onPagar={pagar} desabilitado={false} processando={processando} />
        )}
      </>
    )
  }

  const concluido = !['ocioso', 'processando', 'demorado', 'erro'].includes(estado.fase)

  return (
    <div className="pagina pagina-pagamento">
      {concluido ? null : link(voltar, '← Voltar aos assentos', 'link-voltar')}
      <h1>Pagamento</h1>

      <div className="compra-corpo">
        <section aria-label="Pagamento" className="compra-mapa">
          {conteudo()}
        </section>
        <div className="compra-lateral">
          <ResumoReserva reserva={reserva} segundosRestantes={contando ? restante : null} />
        </div>
      </div>
    </div>
  )
}
