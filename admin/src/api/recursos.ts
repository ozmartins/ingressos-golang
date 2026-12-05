import { FORMULARIOS, type CampoDef } from './formularios'
import type { Controller } from './tabela'
import {
  dataHora,
  duracao,
  formatarFileiras,
  juntar,
  numero,
  preco,
  rotulo,
  situacao,
  texto,
  type Registro,
} from './valores'

/** Os recursos do catálogo que o painel administra. */
export type Recurso = 'filmes' | 'cinemas' | 'salas' | 'sessoes'

export interface Coluna {
  titulo: string
  valor: (o: Registro) => string
}

export interface Item {
  titulo: string
  valor: string
}

export interface OpcaoFiltro {
  valor: string
  rotulo: string
}

export interface Filtro {
  chave: string
  rotulo: string
  tipo: 'opcao' | 'data' | 'relacionado'
  opcoes?: OpcaoFiltro[]
  relacionado?: Recurso
}

export interface Relacionado {
  recurso: Recurso
  rotuloItem: (o: Registro) => string
  /**
   * Cascata: a lista só traz os itens do valor escolhido em outro campo do
   * formulário (ex.: salas do cinema escolhido). Trocar aquele campo limpa este.
   */
  filtradoPor?: { campo: string; parametro: string; aviso: string }
}

export interface ConfigRecurso {
  controller: Controller
  rota: string
  rotulo: string
  rotuloSingular: string
  /** "o" ou "a": concordância nas mensagens ("Novo filme", "Nova sala"). */
  artigo: 'o' | 'a'
  colunas: Coluna[]
  detalhes: (o: Registro) => Item[]
  filtros: Filtro[]
  formularioCriar: CampoDef[]
  formularioEditar: CampoDef[]
  /** Campos `uuid` do formulário/filtros que apontam para outro recurso. */
  relacionados: Record<string, Relacionado>
  tituloRegistro: (o: Registro) => string
  descricaoRemocao: (o: Registro) => string
}

const id = (o: Registro) => texto(o, 'id') ?? ''

const ATIVO_OPCOES: OpcaoFiltro[] = [
  { valor: 'true', rotulo: 'Ativos' },
  { valor: 'false', rotulo: 'Inativos' },
]

function itens(...pares: Array<[string, string | undefined]>): Item[] {
  return pares.filter((p): p is [string, string] => p[1] !== undefined && p[1] !== '').map(([titulo, valor]) => ({ titulo, valor }))
}

const FILMES_REL: Relacionado = { recurso: 'filmes', rotuloItem: (o) => texto(o, 'titulo') ?? id(o) }
const CINEMAS_REL: Relacionado = { recurso: 'cinemas', rotuloItem: (o) => texto(o, 'nome') ?? id(o) }
const SALAS_REL: Relacionado = {
  recurso: 'salas',
  rotuloItem: (o) =>
    juntar([
      texto(o, 'cinema_nome') ?? texto(o, 'cinema_id')?.slice(0, 8),
      `Sala ${numero(o, 'numero') ?? '?'}`,
      texto(o, 'tipo_tela'),
      o.ativo === false ? 'inativa' : undefined,
    ]),
}
const SALAS_DO_CINEMA_REL: Relacionado = {
  ...SALAS_REL,
  filtradoPor: { campo: 'cinema_id', parametro: 'cinema_id', aviso: 'Escolha o cinema primeiro' },
}
const cinemaDaSala = (o: Registro): string => texto(o, 'cinema_nome') ?? texto(o, 'cinema_id') ?? ''

const salaDaGrade = (o: Registro): string => {
  const n = numero(o, 'sala_numero')
  if (n === undefined) return texto(o, 'sala_id') ?? ''
  return `${n}${texto(o, 'tipo_tela') ? ` (${texto(o, 'tipo_tela')})` : ''}`
}

const form = (controller: Recurso, acao: 'criar' | 'atualizar'): CampoDef[] =>
  FORMULARIOS[`${controller}.${acao}`] ?? []

export const RECURSOS: Record<Recurso, ConfigRecurso> = {
  filmes: {
    controller: 'filmes',
    rota: '/filmes',
    rotulo: 'Filmes',
    rotuloSingular: 'filme',
    artigo: 'o',
    colunas: [
      { titulo: 'Título', valor: (o) => texto(o, 'titulo') ?? '' },
      { titulo: 'Duração', valor: duracao },
      { titulo: 'Classificação', valor: (o) => texto(o, 'classificacao_etaria') ?? '' },
      { titulo: 'Gênero', valor: (o) => texto(o, 'genero') ?? '' },
      { titulo: 'Status', valor: (o) => rotulo(o.status) },
    ],
    detalhes: (o) =>
      itens(
        ['Título', texto(o, 'titulo')],
        ['Duração', duracao(o)],
        ['Classificação etária', texto(o, 'classificacao_etaria')],
        ['Gênero', texto(o, 'genero')],
        ['Status', rotulo(o.status)],
        ['Sinopse', texto(o, 'sinopse')],
        ['Imagem', texto(o, 'imagem_url')],
        ['Id', id(o)],
      ),
    filtros: [
      {
        chave: 'status',
        rotulo: 'Status',
        tipo: 'opcao',
        opcoes: [
          { valor: 'EM_CARTAZ', rotulo: 'Em cartaz' },
          { valor: 'BREVE', rotulo: 'Em breve' },
          { valor: 'FORA_DE_CARTAZ', rotulo: 'Fora de cartaz' },
        ],
      },
    ],
    formularioCriar: form('filmes', 'criar'),
    formularioEditar: form('filmes', 'atualizar'),
    relacionados: {},
    tituloRegistro: (o) => texto(o, 'titulo') ?? id(o),
    descricaoRemocao: (o) => `Remover o filme «${texto(o, 'titulo') ?? id(o)}»?`,
  },

  cinemas: {
    controller: 'cinemas',
    rota: '/cinemas',
    rotulo: 'Cinemas',
    rotuloSingular: 'cinema',
    artigo: 'o',
    colunas: [
      { titulo: 'Nome', valor: (o) => texto(o, 'nome') ?? '' },
      { titulo: 'Endereço', valor: (o) => texto(o, 'endereco') ?? '' },
      { titulo: 'Cidade/UF', valor: (o) => juntar([texto(o, 'cidade'), texto(o, 'estado')], '/') },
      { titulo: 'Situação', valor: (o) => situacao(o, 'Ativo', 'Inativo') },
    ],
    detalhes: (o) =>
      itens(
        ['Nome', texto(o, 'nome')],
        ['Endereço', texto(o, 'endereco')],
        ['Cidade/UF', juntar([texto(o, 'cidade'), texto(o, 'estado')], '/')],
        ['Situação', situacao(o, 'Ativo', 'Inativo')],
        ['Id', id(o)],
      ),
    filtros: [{ chave: 'ativo', rotulo: 'Situação', tipo: 'opcao', opcoes: ATIVO_OPCOES }],
    formularioCriar: form('cinemas', 'criar'),
    formularioEditar: form('cinemas', 'atualizar'),
    relacionados: {},
    tituloRegistro: (o) => texto(o, 'nome') ?? id(o),
    descricaoRemocao: (o) => `Remover o cinema «${texto(o, 'nome') ?? id(o)}»?`,
  },

  salas: {
    controller: 'salas',
    rota: '/salas',
    rotulo: 'Salas',
    rotuloSingular: 'sala',
    artigo: 'a',
    colunas: [
      { titulo: 'Cinema', valor: cinemaDaSala },
      { titulo: 'Número', valor: (o) => String(numero(o, 'numero') ?? '') },
      { titulo: 'Tela', valor: (o) => texto(o, 'tipo_tela') ?? '' },
      { titulo: 'Lugares', valor: (o) => String(numero(o, 'capacidade_total') ?? '') },
      { titulo: 'Fileiras', valor: (o) => formatarFileiras(o.fileiras) },
      { titulo: 'Situação', valor: (o) => situacao(o, 'Ativa', 'Inativa') },
    ],
    detalhes: (o) =>
      itens(
        ['Número', String(numero(o, 'numero') ?? '')],
        ['Tipo de tela', texto(o, 'tipo_tela')],
        ['Lugares', String(numero(o, 'capacidade_total') ?? '')],
        ['Fileiras', formatarFileiras(o.fileiras)],
        ['Situação', situacao(o, 'Ativa', 'Inativa')],
        ['Cinema', cinemaDaSala(o)],
        ['Id', id(o)],
      ),
    filtros: [
      { chave: 'cinema_id', rotulo: 'Cinema', tipo: 'relacionado', relacionado: 'cinemas' },
      { chave: 'ativo', rotulo: 'Situação', tipo: 'opcao', opcoes: ATIVO_OPCOES },
    ],
    formularioCriar: form('salas', 'criar'),
    formularioEditar: form('salas', 'atualizar'),
    relacionados: { cinema_id: CINEMAS_REL },
    tituloRegistro: (o) => juntar([texto(o, 'cinema_nome'), `Sala ${numero(o, 'numero') ?? id(o)}`]),
    descricaoRemocao: (o) => `Remover a sala ${numero(o, 'numero') ?? id(o)}?`,
  },

  sessoes: {
    controller: 'sessoes',
    rota: '/sessoes',
    rotulo: 'Sessões',
    rotuloSingular: 'sessão',
    artigo: 'a',
    colunas: [
      { titulo: 'Filme', valor: (o) => texto(o, 'filme_titulo') ?? texto(o, 'filme_id') ?? '' },
      { titulo: 'Cinema', valor: (o) => texto(o, 'cinema_nome') ?? texto(o, 'cinema_id') ?? '' },
      { titulo: 'Sala', valor: salaDaGrade },
      { titulo: 'Início', valor: (o) => dataHora(o.data_hora_inicio) },
      { titulo: 'Idioma', valor: (o) => rotulo(o.idioma) },
      { titulo: 'Preço', valor: (o) => preco(o.preco_base) },
      { titulo: 'Status', valor: (o) => rotulo(o.status) },
    ],
    detalhes: (o) =>
      itens(
        ['Filme', texto(o, 'filme_titulo') ?? texto(o, 'filme_id')],
        ['Cinema', texto(o, 'cinema_nome') ?? texto(o, 'cinema_id')],
        ['Sala', salaDaGrade(o)],
        ['Início', dataHora(o.data_hora_inicio)],
        ['Idioma', rotulo(o.idioma)],
        ['Preço', preco(o.preco_base)],
        ['Status', rotulo(o.status)],
        ['Id', id(o)],
      ),
    filtros: [
      { chave: 'filme_id', rotulo: 'Filme', tipo: 'relacionado', relacionado: 'filmes' },
      { chave: 'cinema_id', rotulo: 'Cinema', tipo: 'relacionado', relacionado: 'cinemas' },
      { chave: 'data', rotulo: 'Data', tipo: 'data' },
    ],
    formularioCriar: form('sessoes', 'criar'),
    formularioEditar: form('sessoes', 'atualizar'),
    relacionados: { filme_id: FILMES_REL, cinema_id: CINEMAS_REL, sala_id: SALAS_DO_CINEMA_REL },
    tituloRegistro: (o) =>
      juntar([texto(o, 'filme_titulo') ?? 'Sessão', dataHora(o.data_hora_inicio)], ' — '),
    descricaoRemocao: (o) =>
      `Remover a sessão de «${texto(o, 'filme_titulo') ?? id(o)}» em ${dataHora(o.data_hora_inicio) || 'data não informada'}?`,
  },
}

export const ORDEM_RECURSOS: Recurso[] = ['filmes', 'cinemas', 'salas', 'sessoes']

export function ehRecurso(nome: string | undefined): nome is Recurso {
  return nome !== undefined && (ORDEM_RECURSOS as string[]).includes(nome)
}

/** Filtros `relacionado` apontam para esses itens; usa os mesmos rótulos dos formulários. */
export const RELACIONADOS_DE_FILTRO: Record<Recurso, Relacionado> = {
  filmes: FILMES_REL,
  cinemas: CINEMAS_REL,
  salas: SALAS_REL,
  sessoes: { recurso: 'sessoes', rotuloItem: id },
}
