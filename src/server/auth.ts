import { auth } from '@/auth'

import { ForbiddenError, UnauthorizedError } from './authErrors'
import { isProgramOwner } from './programOwners'
import { getSchoolStore, getUserStore } from './storage/runtime'
import { SchoolNotFoundError } from './storage/schools'

import type { Actor } from './storage/actor'
import type { SchoolScope } from './storage/scope'

export type SchoolRole = 'admin' | 'mentor'

export function isSchoolRole(value: unknown): value is SchoolRole {
  return value === 'admin' || value === 'mentor'
}

export type Viewer = {
  actor: Actor
  githubId: number
  login: string
  programOwner: boolean
  memberships: ReadonlyMap<string, SchoolRole>
}

export { ForbiddenError, UnauthorizedError } from './authErrors'

export function viewerScope(viewer: Viewer): SchoolScope {
  return new Set(viewer.memberships.keys())
}

export function requireSchoolRole(
  viewer: Viewer,
  schoolId: string,
  role: SchoolRole,
): void {
  const membership = viewer.memberships.get(schoolId)
  if (!membership) throw new SchoolNotFoundError('School not found')
  if (role === 'admin' && membership !== 'admin') {
    throw new ForbiddenError('Not allowed')
  }
}

export function requireSchoolManager(viewer: Viewer, schoolId: string): void {
  if (!viewer.programOwner) requireSchoolRole(viewer, schoolId, 'admin')
}

export async function requireExistingSchoolManager(
  viewer: Viewer,
  schoolId: string,
): Promise<void> {
  requireSchoolManager(viewer, schoolId)
  if (viewer.programOwner && !(await getSchoolStore().schoolExists(schoolId))) {
    throw new SchoolNotFoundError('School not found')
  }
}

export function requireProgramOwner(viewer: Viewer): void {
  if (!viewer.programOwner) throw new ForbiddenError('Not allowed')
}

export async function getViewer(): Promise<Viewer | null> {
  const session = await auth()
  const githubId = session?.user?.githubId
  if (
    typeof githubId !== 'number' ||
    !Number.isSafeInteger(githubId) ||
    githubId <= 0
  )
    return null

  const access = await getUserStore().findAccess(githubId)
  if (!access) return null

  const { user, memberships } = access
  const programOwner = isProgramOwner(githubId)
  if (!programOwner && !memberships.length) return null

  return {
    actor: { id: user.id, name: user.displayName?.trim() || user.githubLogin },
    githubId: user.githubId,
    login: user.githubLogin,
    programOwner,
    memberships: new Map(
      memberships.map(({ schoolId, role }) => [schoolId, role]),
    ),
  }
}

export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer()
  if (!viewer) throw new UnauthorizedError('Authentication required')
  return viewer
}
