export const ROSTER_RETURN_KEY = 't2e.students.returnTo'
export const STUDENTS_FLASH_KEY = 't2e.students.flash'

export function rememberRosterUrl(url: string): void {
  try {
    sessionStorage.setItem(ROSTER_RETURN_KEY, url)
  } catch {
    /* Storage may be unavailable. */
  }
}

export function rosterReturnUrl(schoolId: string): string {
  try {
    const url = sessionStorage.getItem(ROSTER_RETURN_KEY)
    if (url === '/students' || url?.startsWith('/students?')) return url
  } catch {
    /* Storage may be unavailable. */
  }
  return `/students?school=${encodeURIComponent(schoolId)}`
}
