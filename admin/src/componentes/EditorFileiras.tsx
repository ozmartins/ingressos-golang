import { FILEIRA_VAZIA, type FileiraForm } from '../api/formulario'
import { TIPOS_FILEIRA } from '../api/formularios'
import { rotulo } from '../api/valores'

interface Props {
  linhas: FileiraForm[]
  erro?: string
  onMudar: (linhas: FileiraForm[]) => void
}

export function EditorFileiras({ linhas, erro, onMudar }: Props) {
  const alterar = (i: number, parcial: Partial<FileiraForm>) =>
    onMudar(linhas.map((l, j) => (j === i ? { ...l, ...parcial } : l)))

  return (
    <fieldset className="campo formulario__largo" aria-describedby={erro ? 'erro-fileiras' : undefined}>
      <legend className="campo__rotulo">
        Fileiras{' '}
        <span className="campo__obrigatorio" aria-hidden="true">
          *
        </span>
      </legend>
      <div className="fileiras">
        {linhas.map((l, i) => (
          <div className="fileiras__linha" key={i}>
            <input
              type="text"
              aria-label={`Letra da fileira ${i + 1}`}
              placeholder="Letra (A–Z)"
              maxLength={5}
              value={l.fileira}
              onChange={(e) => alterar(i, { fileira: e.target.value })}
            />
            <input
              type="number"
              min={1}
              step={1}
              aria-label={`Assentos da fileira ${i + 1}`}
              placeholder="Assentos"
              value={l.assentos}
              onChange={(e) => alterar(i, { assentos: e.target.value })}
            />
            <select
              aria-label={`Tipo dos assentos da fileira ${i + 1}`}
              value={l.tipo}
              onChange={(e) => alterar(i, { tipo: e.target.value })}
            >
              {TIPOS_FILEIRA.map((t) => (
                <option key={t} value={t}>
                  {rotulo(t)}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="botao botao--pequeno"
              aria-label={`Remover fileira ${i + 1}`}
              disabled={linhas.length === 1}
              onClick={() => onMudar(linhas.filter((_, j) => j !== i))}
            >
              Remover
            </button>
          </div>
        ))}
        <div>
          <button type="button" className="botao botao--pequeno" onClick={() => onMudar([...linhas, { ...FILEIRA_VAZIA }])}>
            Adicionar fileira
          </button>
        </div>
      </div>
      {erro && (
        <span id="erro-fileiras" className="campo__erro" role="alert">
          {erro}
        </span>
      )}
    </fieldset>
  )
}
