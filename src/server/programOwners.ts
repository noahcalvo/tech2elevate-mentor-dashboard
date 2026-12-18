export function parseProgramOwnerIds(
  value: string | undefined,
): ReadonlySet<number> {
  if (!value?.trim()) return new Set()

  return new Set(
    value.split(',').map((entry) => {
      const digits = entry.trim()
      const id = Number(digits)
      if (!/^\d+$/.test(digits) || !Number.isSafeInteger(id) || id <= 0) {
        throw new Error('PROGRAM_OWNER_GITHUB_IDS is invalid')
      }
      return id
    }),
  )
}

export function isProgramOwner(githubId: number, env = process.env): boolean {
  return parseProgramOwnerIds(env.PROGRAM_OWNER_GITHUB_IDS).has(githubId)
}
