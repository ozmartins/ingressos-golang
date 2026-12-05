import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { atualizar, criar, obter } from '../api/catalogo'
import { mapearErrosApi, valoresIniciais, validarTudo, type ValoresForm } from '../api/formulario'
import type { ConfigRecurso } from '../api/recursos'
import type { Registro } from '../api/valores'
import { CampoFormulario } from '../componentes/CampoFormulario'
import { EditorFileiras } from '../componentes/EditorFileiras'
import { Carregando, ErroCarga } from '../componentes/Estado'
import { useRemoto } from '../componentes/useRemoto'
import { useAvisos } from '../layout/Avisos'
import { useSessao } from '../sessao/ContextoSessao'
import { useTratarErro } from '../sessao/useTratarErro'
import { useConfigRecurso } from './RotaRecurso'

/** Criação (`/<recurso>/novo`) e edição (`/<recurso>/:id/editar`). */
export function FormularioRecurso() {
  const recurso = useConfigRecurso()
  const { id } = useParams()
  return id === undefined ? <Formulario recurso={recurso} /> : <Edicao recurso={recurso} id={id} />
}

function Edicao({ recurso, id }: { recurso: ConfigRecurso; id: string }) {
  const { ctx } = useSessao()
  const { estado, recarregar } = useRemoto(() => obter(ctx, recurso.controller, id), `editar:${recurso.controller}/${id}`)
  if (estado.fase === 'carregando') return <div className="pagina"><Carregando /></div>
  if (estado.fase === 'erro') {
    return (
      <div className="pagina">
        <ErroCarga erro={estado.erro} onTentarDeNovo={estado.erro.status === 404 ? undefined : recarregar} />
        <Link to={recurso.rota}>Voltar para {recurso.rotulo.toLowerCase()}</Link>
      </div>
    )
  }
  return <Formulario recurso={recurso} id={id} registro={estado.dados} />
}

interface PropsFormulario {
  recurso: ConfigRecurso
  id?: string
  registro?: Registro
}

function Formulario({ recurso, id, registro }: PropsFormulario) {
  const editando = id !== undefined
  const campos = editando ? recurso.formularioEditar : recurso.formularioCriar
  const { ctx } = useSessao()
  const { avisar } = useAvisos()
  const tratarErro = useTratarErro()
  const navegar = useNavigate()

  const [valores, setValores] = useState<ValoresForm>(() => valoresIniciais(campos, registro))
  const [erros, setErros] = useState<Record<string, string>>({})
  const [geral, setGeral] = useState<string[]>([])
  const [enviando, setEnviando] = useState(false)
  const [tentativasInvalidas, setTentativasInvalidas] = useState(0)
  const emEnvio = useRef(false)
  const formRef = useRef<HTMLFormElement>(null)

  // Leva o foco ao primeiro campo com problema depois de cada tentativa inválida.
  useEffect(() => {
    if (tentativasInvalidas === 0) return
    const alvo =
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]') ??
      formRef.current?.querySelector<HTMLElement>('fieldset[aria-describedby] input')
    alvo?.focus()
  }, [tentativasInvalidas])

  /** Filtro da lista de um campo em cascata; `null` enquanto o campo do qual depende está vazio. */
  function filtroDaCascata(chave: string): Record<string, string> | undefined | null {
    const dep = recurso.relacionados[chave]?.filtradoPor
    if (dep === undefined || !campos.some((c) => c.chave === dep.campo)) return undefined
    const escolhido = valores.campos[dep.campo] ?? ''
    return escolhido === '' ? null : { [dep.parametro]: escolhido }
  }

  /** Muda um campo e limpa os que dependem dele (ex.: trocar o cinema limpa a sala). */
  function mudarCampo(chave: string, valor: string) {
    setValores((atual) => {
      const novos = { ...atual.campos, [chave]: valor }
      if (atual.campos[chave] !== valor) {
        for (const [outro, rel] of Object.entries(recurso.relacionados)) {
          if (rel.filtradoPor?.campo === chave && outro in novos) novos[outro] = ''
        }
      }
      return { ...atual, campos: novos }
    })
  }

  const titulo = editando
    ? `Editar ${recurso.rotuloSingular}`
    : `${recurso.artigo === 'a' ? 'Nova' : 'Novo'} ${recurso.rotuloSingular}`

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (emEnvio.current) return
    const r = validarTudo(campos, valores)
    if (r.corpo === undefined) {
      setErros(r.erros)
      setGeral([])
      setTentativasInvalidas((n) => n + 1)
      return
    }
    emEnvio.current = true
    setEnviando(true)
    setErros({})
    setGeral([])
    const resposta = editando
      ? await atualizar(ctx, recurso.controller, id, r.corpo)
      : await criar(ctx, recurso.controller, r.corpo)
    emEnvio.current = false
    setEnviando(false)
    if (resposta.ok) {
      avisar('sucesso', `${recurso.rotuloSingular[0].toUpperCase()}${recurso.rotuloSingular.slice(1)} ${editando ? 'atualizad' : 'cadastrad'}${recurso.artigo} com sucesso.`)
      navegar(recurso.rota)
      return
    }
    const resumo = tratarErro(resposta.erro)
    const { porCampo, geral: outras } = mapearErrosApi(resposta.erro, campos)
    setErros(porCampo)
    setGeral(Object.keys(porCampo).length > 0 && outras.length === 0 ? [resposta.erro.titulo] : [resumo])
    setTentativasInvalidas((n) => n + 1)
  }

  return (
    <div className="pagina">
      <p className="migalhas">
        <Link to={recurso.rota}>{recurso.rotulo}</Link> / {editando ? 'editar' : 'novo'}
      </p>
      <h1>{titulo}</h1>
      <form ref={formRef} className="formulario cartao" noValidate onSubmit={(e) => void enviar(e)}>
        {geral.length > 0 && (
          <div className="banner banner--erro" role="alert">
            {geral.map((m) => (
              <div key={m}>{m}</div>
            ))}
          </div>
        )}
        <div className="formulario__grade">
          {campos.map((c) =>
            c.tipo === 'fileiras' ? (
              <EditorFileiras
                key={c.chave}
                linhas={valores.fileiras}
                erro={erros[c.chave]}
                onMudar={(linhas) => setValores((v) => ({ ...v, fileiras: linhas }))}
              />
            ) : (
              <CampoFormulario
                key={c.chave}
                campo={c}
                valor={valores.campos[c.chave] ?? ''}
                erro={erros[c.chave]}
                relacionado={recurso.relacionados[c.chave]}
                filtroRelacionado={filtroDaCascata(c.chave)}
                onMudar={(v) => mudarCampo(c.chave, v)}
              />
            ),
          )}
        </div>
        <div className="formulario__acoes">
          <button type="submit" className="botao botao--primario" disabled={enviando}>
            {enviando ? 'Salvando…' : 'Salvar'}
          </button>
          <Link className="botao" to={recurso.rota}>
            Cancelar
          </Link>
        </div>
      </form>
    </div>
  )
}
