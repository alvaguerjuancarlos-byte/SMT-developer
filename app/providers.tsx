'use client'

import { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'

const PUBLIC_ROUTES = ['/login', '/registro', '/recuperar']

export type TerrainData = {
  nombre: string
  direccion: string
  colonia: string
  municipio: string
  estado: string
  superficieTotal: string
  frente: string
  fondo: string
  formaTerreno: string
  topografia: string
  usoSuelo: string
  cus: string
  cos: string
  nivelesMax: string
  densidad: string
  agua: boolean
  drenaje: boolean
  electricidad: boolean
  gas: boolean
  telecomunicaciones: boolean
  precioTotal: string
  precioPorM2: string
  formaPago: string
  situacionFiscal: string
  escrituras: boolean
  planoCatastral: boolean
  docUsoSuelo: boolean
  observaciones: string
}

const defaultTerrain: TerrainData = {
  nombre: '',
  direccion: '',
  colonia: '',
  municipio: '',
  estado: '',
  superficieTotal: '',
  frente: '',
  fondo: '',
  formaTerreno: 'rectangular',
  topografia: 'plano',
  usoSuelo: '',
  cus: '',
  cos: '',
  nivelesMax: '',
  densidad: '',
  agua: false,
  drenaje: false,
  electricidad: false,
  gas: false,
  telecomunicaciones: false,
  precioTotal: '',
  precioPorM2: '',
  formaPago: 'contado',
  situacionFiscal: 'escriturado',
  escrituras: false,
  planoCatastral: false,
  docUsoSuelo: false,
  observaciones: '',
}

type AppContextType = {
  currentStep: 1 | 2 | 3
  setCurrentStep: (s: 1 | 2 | 3) => void
  terrain: TerrainData
  setTerrain: (d: TerrainData) => void
  prospectionSaved: boolean
  setProspectionSaved: (v: boolean) => void
}

const AppContext = createContext<AppContextType | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1)
  const [terrain, setTerrain] = useState<TerrainData>(defaultTerrain)
  const [prospectionSaved, setProspectionSaved] = useState(false)
  const [session, setSession] = useState<Session | null | undefined>(undefined) // undefined = todavía no se sabe
  const router = useRouter()
  const pathname = usePathname()

  // Se suscribe UNA sola vez durante toda la vida del provider — separado del
  // efecto de abajo para no re-suscribirse cada vez que cambia la ruta (eso
  // causaba un ciclo: onAuthStateChange dispara su evento inicial en cuanto
  // te suscribes, y al re-suscribirte en cada pathname distinto se disparaban
  // redirects en cascada).
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  // Decide si redirigir — pura función de sesión + ruta actual, sin volver a suscribirse a nada.
  useEffect(() => {
    if (session === undefined) return // todavía cargando la sesión inicial
    const isPublic = PUBLIC_ROUTES.includes(pathname)
    if (!session && !isPublic) {
      // Un terreno enviado desde SMT Terra llega en la URL: se guarda para volver a él al entrar.
      if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('origen') === 'smtlands') {
        localStorage.setItem('smt_volver_a', pathname + window.location.search)
      }
      router.replace('/login')
    }
  }, [session, pathname, router])

  return (
    <AppContext.Provider value={{
      currentStep, setCurrentStep, terrain, setTerrain, prospectionSaved, setProspectionSaved,
    }}>
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
