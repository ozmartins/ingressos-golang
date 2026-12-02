import type { InfoPagina } from '../api/catalogo'

export function Paginacao({ info, onIr }: { info: InfoPagina; onIr: (pagina: number) => void }) {
  const paginas = info.tamanho > 0 ? Math.max(1, Math.ceil(info.total / info.tamanho)) : 1
  return (
    <nav className="paginacao" aria-label="Paginação">
      <span>
        Página {info.pagina} de {paginas} · {info.total} {info.total === 1 ? 'registro' : 'registros'}
      </span>
      <div className="paginacao__botoes">
        <button type="button" className="botao botao--pequeno" disabled={info.pagina <= 1} onClick={() => onIr(info.pagina - 1)}>
          Anterior
        </button>
        <button type="button" className="botao botao--pequeno" disabled={!info.temProxima} onClick={() => onIr(info.pagina + 1)}>
          Próxima
        </button>
      </div>
    </nav>
  )
}
