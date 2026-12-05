import type { CampoDef } from '../api/formularios'
import type { Relacionado } from '../api/recursos'
import { rotulo } from '../api/valores'
import { CampoRelacionado } from './CampoRelacionado'

interface Props {
  campo: CampoDef
  valor: string
  erro?: string
  relacionado?: Relacionado
  /** Filtro da listagem do relacionado (cascata); `null` = o campo do qual depende está vazio. */
  filtroRelacionado?: Record<string, string> | null
  onMudar: (valor: string) => void
}

const TEXTO_LONGO = new Set(['sinopse'])

export function CampoFormulario({ campo, valor, erro, relacionado, filtroRelacionado, onMudar }: Props) {
  const id = `campo-${campo.chave}`
  const idErro = `erro-${campo.chave}`
  const idAjuda = `ajuda-${campo.chave}`
  const descritoPor = [erro ? idErro : null, campo.valorPadrao ? idAjuda : null].filter(Boolean).join(' ') || undefined
  const comum = {
    id,
    'aria-invalid': erro !== undefined,
    'aria-describedby': descritoPor,
    required: campo.obrigatorio && campo.tipo !== 'logico',
  } as const

  let controle
  switch (campo.tipo) {
    case 'logico':
      return (
        <div className="campo">
          <div className="caixa-marcacao">
            <input
              type="checkbox"
              id={id}
              checked={valor === 'true'}
              aria-describedby={descritoPor}
              onChange={(e) => onMudar(e.target.checked ? 'true' : 'false')}
            />
            <label htmlFor={id}>{campo.rotulo}</label>
          </div>
          {erro && (
            <span id={idErro} className="campo__erro" role="alert">
              {erro}
            </span>
          )}
        </div>
      )
    case 'opcao':
      controle = (
        <select {...comum} value={valor} onChange={(e) => onMudar(e.target.value)}>
          {(campo.obrigatorio || valor === '') && <option value="">{campo.obrigatorio ? 'Selecione' : '—'}</option>}
          {campo.opcoes.map((o) => (
            <option key={o} value={o}>
              {rotulo(o)}
            </option>
          ))}
        </select>
      )
      break
    case 'uuid':
      controle =
        relacionado !== undefined ? (
          <CampoRelacionado
            id={id}
            relacionado={relacionado}
            valor={valor}
            invalido={erro !== undefined}
            descritoPor={descritoPor}
            filtro={filtroRelacionado}
            onMudar={onMudar}
          />
        ) : (
          <input {...comum} type="text" placeholder="Id (UUID)" value={valor} onChange={(e) => onMudar(e.target.value)} />
        )
      break
    case 'inteiro':
      controle = (
        <input {...comum} type="number" step={1} min={campo.minimo} value={valor} onChange={(e) => onMudar(e.target.value)} />
      )
      break
    case 'decimal':
      controle = (
        <input {...comum} type="text" inputMode="decimal" value={valor} onChange={(e) => onMudar(e.target.value)} />
      )
      break
    case 'datahora':
      controle = (
        <input {...comum} type="datetime-local" value={valor} onChange={(e) => onMudar(e.target.value)} />
      )
      break
    case 'texto':
      controle = TEXTO_LONGO.has(campo.chave) ? (
        <textarea {...comum} rows={4} value={valor} onChange={(e) => onMudar(e.target.value)} />
      ) : (
        <input {...comum} type="text" maxLength={campo.maxTamanho} value={valor} onChange={(e) => onMudar(e.target.value)} />
      )
      break
    case 'fileiras':
      return null
  }

  return (
    <div className={`campo${TEXTO_LONGO.has(campo.chave) ? ' formulario__largo' : ''}`}>
      <label htmlFor={id}>
        {campo.rotulo}
        {campo.obrigatorio && (
          <span className="campo__obrigatorio" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>
      {controle}
      {campo.valorPadrao && (
        <span id={idAjuda} className="campo__ajuda">
          Padrão: {rotulo(campo.valorPadrao)}
        </span>
      )}
      {erro && (
        <span id={idErro} className="campo__erro" role="alert">
          {erro}
        </span>
      )}
    </div>
  )
}
