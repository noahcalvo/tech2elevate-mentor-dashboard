import { AppFrame } from '@/components/layout/AppFrame'
import { NoAccess } from '@/components/NoAccess'
import { UnsavedChangesProvider } from '@/components/UnsavedChanges'
import { ViewerProvider } from '@/components/ViewerProvider'
import { getViewer } from '@/server/auth'

import type { PropsWithChildren } from 'react'
import type { ClientViewer } from '@/components/ViewerProvider'

export default async function WorkspaceLayout({ children }: PropsWithChildren) {
  const viewer = await getViewer()
  if (!viewer) return <NoAccess />

  const clientViewer: ClientViewer = {
    name: viewer.actor.name,
    login: viewer.login,
    programOwner: viewer.programOwner,
    memberships: Array.from(viewer.memberships, ([schoolId, role]) => ({
      schoolId,
      role,
    })),
  }

  return (
    <ViewerProvider viewer={clientViewer}>
      <UnsavedChangesProvider>
        <AppFrame>{children}</AppFrame>
      </UnsavedChangesProvider>
    </ViewerProvider>
  )
}
