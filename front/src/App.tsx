import { useState } from 'react'
import type { Cinema, Filme } from './api/tipos'
import { CabecalhoSite } from './componentes/CabecalhoSite'
import { PaginaCinema, type CarregadoresCinema } from './componentes/PaginaCinema'
import { PaginaCompra, type CarregadoresCompra } from './componentes/PaginaCompra'
import { PaginaFilme, type CarregadoresFilme } from './componentes/PaginaFilme'
import { PaginaInicial } from './componentes/PaginaInicial'
import { PaginaMeusIngressos, type CarregadoresMeusIngressos } from './componentes/PaginaMeusIngressos'
import { PaginaPagamento } from './componentes/PaginaPagamento'
import { useRota } from './hooks/useRota'
import { useSessao } from './hooks/useSessao'

interface Props {
  /** Injetáveis para testes; por padrão consultam o catálogo. */
  carregarFilmes?: () => Promise<Filme[]>
  carregarCinemas?: () => Promise<Cinema[]>
  carregadoresCinema?: Partial<CarregadoresCinema>
  carregadoresFilme?: Partial<CarregadoresFilme>
  carregadoresCompra?: Partial<CarregadoresCompra>
  carregadoresMeusIngressos?: Partial<CarregadoresMeusIngressos>
}

/**
 * A página inicial, uma vez aberta, permanece montada (oculta) enquanto o
 * detalhe de um cinema é exibido: assim aba, filtros e dados sobrevivem ao "voltar".
 */
function App({ carregarFilmes, carregarCinemas, carregadoresCinema, carregadoresFilme, carregadoresCompra, carregadoresMeusIngressos }: Props) {
  const [rota] = useRota()
  const { sessao, sair } = useSessao()
  const [inicioAberto, setInicioAberto] = useState(rota.tipo === 'inicio')
  if (rota.tipo === 'inicio' && !inicioAberto) setInicioAberto(true)

  return (
    <>
      <CabecalhoSite sessao={sessao} onSair={sair} />
      {inicioAberto ? (
        <div hidden={rota.tipo !== 'inicio'}>
          <PaginaInicial carregarFilmes={carregarFilmes} carregarCinemas={carregarCinemas} />
        </div>
      ) : null}
      {rota.tipo === 'cinema' ? (
        <PaginaCinema key={rota.id} id={rota.id} carregadores={carregadoresCinema} />
      ) : null}
      {rota.tipo === 'filme' ? <PaginaFilme key={rota.id} id={rota.id} carregadores={carregadoresFilme} /> : null}
      {rota.tipo === 'compra' ? (
        <PaginaCompra
          key={`${rota.cinemaId}/${rota.filmeId}`}
          cinemaId={rota.cinemaId}
          filmeId={rota.filmeId}
          sessao={sessao}
          carregadores={carregadoresCompra}
        />
      ) : null}
      {rota.tipo === 'pagamento' ? (
        <PaginaPagamento key={`${rota.cinemaId}/${rota.filmeId}`} cinemaId={rota.cinemaId} filmeId={rota.filmeId} sessao={sessao} />
      ) : null}
      {rota.tipo === 'meus-ingressos' ? <PaginaMeusIngressos sessao={sessao} carregadores={carregadoresMeusIngressos} /> : null}
    </>
  )
}

export default App
