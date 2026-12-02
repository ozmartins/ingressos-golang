import { Outlet, useOutletContext, useParams } from 'react-router-dom'
import { RECURSOS, ehRecurso, type ConfigRecurso } from '../api/recursos'
import { NaoEncontrada } from './NaoEncontrada'

/** Valida o `:recurso` da URL e entrega a configuração às telas filhas. */
export function RotaRecurso() {
  const { recurso } = useParams()
  if (!ehRecurso(recurso)) return <NaoEncontrada />
  return <Outlet context={RECURSOS[recurso]} />
}

export function useConfigRecurso(): ConfigRecurso {
  return useOutletContext<ConfigRecurso>()
}
