'use client'

import { createContext, useContext } from 'react'

import type { PropsWithChildren } from 'react'
import type { SchoolRole } from '@/server/auth'

export type ClientViewer = {
  name: string
  login: string
  programOwner: boolean
  memberships: { schoolId: string; role: SchoolRole }[]
}

const ViewerContext = createContext<ClientViewer | null>(null)

export function ViewerProvider({
  viewer,
  children,
}: PropsWithChildren<{ viewer: ClientViewer }>) {
  return (
    <ViewerContext.Provider value={viewer}>{children}</ViewerContext.Provider>
  )
}

export function useViewer(): ClientViewer {
  const viewer = useContext(ViewerContext)
  if (!viewer) throw new Error('useViewer requires ViewerProvider')
  return viewer
}
