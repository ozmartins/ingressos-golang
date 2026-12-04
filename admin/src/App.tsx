import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { Layout } from './layout/Layout'
import { ProvedorAvisos } from './layout/Avisos'
import { ExigeSessao } from './sessao/ExigeSessao'
import { ProvedorSessao } from './sessao/ContextoSessao'
import { RetornoLogin } from './sessao/RetornoLogin'
import { DetalheRecurso } from './telas/DetalheRecurso'
import { EstadoServico } from './telas/EstadoServico'
import { FormularioRecurso } from './telas/FormularioRecurso'
import { ListaRecurso } from './telas/ListaRecurso'
import { NaoEncontrada } from './telas/NaoEncontrada'
import { Portaria } from './telas/Portaria'
import { RotaRecurso } from './telas/RotaRecurso'

export function Rotas() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<RetornoLogin />} />
        <Route path="/estado" element={<EstadoServico />} />
        <Route
          path="/portaria"
          element={
            <ExigeSessao>
              <Portaria />
            </ExigeSessao>
          }
        />
        <Route path="/:recurso" element={<RotaRecurso />}>
          <Route index element={<ListaRecurso />} />
          <Route
            path="novo"
            element={
              <ExigeSessao>
                <FormularioRecurso />
              </ExigeSessao>
            }
          />
          <Route path=":id" element={<DetalheRecurso />} />
          <Route
            path=":id/editar"
            element={
              <ExigeSessao>
                <FormularioRecurso />
              </ExigeSessao>
            }
          />
        </Route>
        <Route path="*" element={<NaoEncontrada />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <ProvedorSessao>
      <ProvedorAvisos>
        <BrowserRouter>
          <Rotas />
        </BrowserRouter>
      </ProvedorAvisos>
    </ProvedorSessao>
  )
}
