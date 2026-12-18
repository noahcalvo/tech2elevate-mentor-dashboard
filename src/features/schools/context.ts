import type { School } from '@/server/storage/schools'

export const REMEMBERED_SCHOOL_KEY = 't2e.overview.school'
export type SchoolChoice = string | 'all'

export function readRememberedSchool(): string | null {
  try {
    return window.localStorage.getItem(REMEMBERED_SCHOOL_KEY)
  } catch {
    return null
  }
}

export function rememberSchool(id: string): void {
  try {
    window.localStorage.setItem(REMEMBERED_SCHOOL_KEY, id)
  } catch {
    // The URL still carries the choice when storage is unavailable.
  }
}

export function forgetRememberedSchool(): void {
  try {
    window.localStorage.removeItem(REMEMBERED_SCHOOL_KEY)
  } catch {
    // The active choice still ignores the stale value.
  }
}

export function hasSchool(schools: readonly School[], id: string | null) {
  return id !== 'all' && schools.some((school) => school.id === id)
}

export function resolveSchool(
  schools: readonly School[],
  linked: string | null,
  remembered: string | null,
  options?: { allowAll?: boolean },
): SchoolChoice | null {
  if (schools.length === 0) return null
  if (linked === 'all' && options?.allowAll) return 'all'
  if (hasSchool(schools, linked)) return linked
  if (hasSchool(schools, remembered)) return remembered
  if (schools.length === 1 && schools[0].id !== 'all') return schools[0].id
  return options?.allowAll ? 'all' : null
}
