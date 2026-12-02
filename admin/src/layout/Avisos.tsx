import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'

export type TipoAviso = 'sucesso' | 'erro'

interface Aviso {
  id: number
  tipo: TipoAviso
  texto: string
}

interface ValorAvisos {
  avisar: (tipo: TipoAviso, texto: string) => void
}

const Ctx = createContext<ValorAvisos | null>(null)

const DURACAO_SUCESSO_MS = 5000

export function ProvedorAvisos({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([])
  const proximo = useRef(1)

  const dispensar = useCallback((id: number) => setAvisos((a) => a.filter((x) => x.id !== id)), [])
  const avisar = useCallback(
    (tipo: TipoAviso, texto: string) => {
      const id = proximo.current++
      setAvisos((a) => [...a, { id, tipo, texto }])
      if (tipo === 'sucesso') setTimeout(() => dispensar(id), DURACAO_SUCESSO_MS)
    },
    [dispensar],
  )
  const valor = useMemo(() => ({ avisar }), [avisar])

  return (
    <Ctx.Provider value={valor}>
      {children}
      <div className="avisos">
        {avisos.map((a) => (
          <div
            key={a.id}
            className={`aviso${a.tipo === 'erro' ? ' aviso--erro' : ''}`}
            role={a.tipo === 'erro' ? 'alert' : 'status'}
          >
            <span>{a.texto}</span>
            <button type="button" aria-label="Dispensar aviso" onClick={() => dispensar(a.id)}>
              ×
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  )
}

export function useAvisos(): ValorAvisos {
  const v = useContext(Ctx)
  if (v === null) throw new Error('useAvisos fora de <ProvedorAvisos>')
  return v
}
