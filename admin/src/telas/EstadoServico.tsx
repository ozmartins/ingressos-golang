import { useEffect, useState } from 'react'
import { estado as consultarEstado } from '../api/catalogo'
import { mensagemDoErro } from '../api/mensagens'
import { ehObjeto, texto } from '../api/valores'
import { Carregando } from '../componentes/Estado'
import { useRemoto } from '../componentes/useRemoto'
import { useSessao } from '../sessao/ContextoSessao'

export function EstadoServico() {
  const { ctx } = useSessao()
  const { estado, recarregar } = useRemoto(() => consultarEstado(ctx), 'estado')
  const [consultadoEm, setConsultadoEm] = useState<Date | null>(null)

  useEffect(() => {
    if (estado.fase !== 'carregando') setConsultadoEm(new Date())
  }, [estado])

  const dependencias =
    estado.fase === 'ok' && ehObjeto(estado.dados.dependencias) ? Object.entries(estado.dados.dependencias) : []
  const saudavel =
    estado.fase === 'ok' &&
    (texto(estado.dados, 'status') ?? 'ok').toLowerCase() === 'ok' &&
    dependencias.every(([, v]) => String(v).toLowerCase() === 'ok')

  return (
    <div className="pagina">
      <div className="pagina__topo">
        <h1>Estado do serviço</h1>
        <button type="button" className="botao" onClick={recarregar} disabled={estado.fase === 'carregando'}>
          Atualizar
        </button>
      </div>
      <div className="cartao">
        {estado.fase === 'carregando' && <Carregando texto="Consultando o serviço de catálogo…" />}
        {estado.fase === 'erro' && (
          <div role="alert">
            <p>
              <span className="etiqueta" style={{ background: 'var(--cor-erro-fundo)', color: 'var(--cor-perigo)' }}>
                ● Indisponível
              </span>
            </p>
            <p>{mensagemDoErro(estado.erro)}</p>
          </div>
        )}
        {estado.fase === 'ok' && (
          <div role="status">
            <p>
              <span
                className="etiqueta"
                style={
                  saudavel
                    ? { background: 'var(--cor-sucesso-fundo)', color: 'var(--cor-sucesso)' }
                    : { background: 'var(--cor-aviso-fundo)', color: '#7a5b00' }
                }
              >
                {saudavel ? '● Saudável' : '● Degradado'}
              </span>
            </p>
            <h2>Serviço de catálogo</h2>
            {dependencias.length > 0 && (
              <dl className="detalhes">
                {dependencias.flatMap(([nome, valor]) => [
                  <dt key={`t-${nome}`}>{nome}</dt>,
                  <dd key={`v-${nome}`}>{String(valor)}</dd>,
                ])}
              </dl>
            )}
          </div>
        )}
        {consultadoEm && estado.fase !== 'carregando' && (
          <p className="campo__ajuda">Consultado em {consultadoEm.toLocaleString('pt-BR')}</p>
        )}
      </div>
    </div>
  )
}
