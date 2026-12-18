'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'

import {
  forgetRememberedSchool,
  hasSchool,
  readRememberedSchool,
  rememberSchool,
  resolveSchool,
} from './context'
import type { SchoolChoice } from './context'
import type { School } from '@/server/storage/schools'

export function useSchoolContext(
  schools: readonly School[] | null,
  { allowAll = false }: { allowAll?: boolean } = {},
) {
  const router = useRouter()
  const pathname = usePathname()
  const search = useSearchParams().toString()
  const linked = new URLSearchParams(search).get('school')
  const [picked, setPicked] = useState<{
    from: string | null
    school: SchoolChoice
  } | null>(null)
  const [fallback, setFallback] = useState<{
    schools: readonly School[]
    linked: string | null
    school: SchoolChoice | null
  } | null>(null)
  const linkedIsValid =
    !!schools?.length &&
    ((allowAll && linked === 'all') || hasSchool(schools, linked))
  // Keep the choice visible until its URL update arrives, but only while it is
  // still allowed by the same link and the latest school list.
  const pending =
    schools?.length &&
    picked?.from === linked &&
    ((allowAll && picked.school === 'all') || hasSchool(schools, picked.school))
      ? picked.school
      : null

  const setSchool = useCallback(
    (next: SchoolChoice) => {
      if (
        !schools?.length ||
        !(hasSchool(schools, next) || (allowAll && next === 'all'))
      )
        return
      if (next !== 'all') rememberSchool(next)
      setPicked(next === linked ? null : { from: linked, school: next })
      const params = new URLSearchParams(search)
      params.set('school', next)
      router.replace(`${pathname}?${params.toString()}`, { scroll: false })
    },
    [allowAll, linked, pathname, router, schools, search, setPicked],
  )

  useEffect(() => {
    if (!schools) return
    const remembered = readRememberedSchool()
    if (remembered !== null && !hasSchool(schools, remembered)) {
      forgetRememberedSchool()
    }
    if (pending !== null) return
    if (picked) setPicked(null)
    if (linkedIsValid) {
      if (linked !== null && linked !== 'all') rememberSchool(linked)
      return
    }
    if (remembered !== null && hasSchool(schools, remembered)) {
      setSchool(remembered)
      return
    }
    // Display the default without storing an implicit choice.
    const school = resolveSchool(schools, linked, remembered, { allowAll })
    setFallback((previous) =>
      previous?.schools === schools &&
      previous.linked === linked &&
      previous.school === school
        ? previous
        : { schools, linked, school },
    )
  }, [allowAll, linked, linkedIsValid, pending, picked, schools, setSchool])

  return {
    school:
      pending ??
      (linkedIsValid
        ? linked
        : fallback && fallback.schools === schools && fallback.linked === linked
          ? fallback.school
          : null),
    setSchool,
  }
}
