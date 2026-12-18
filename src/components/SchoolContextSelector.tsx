'use client'

import styles from './SchoolContextSelector.module.css'
import Link from 'next/link'
import { useId } from 'react'
import { useViewer } from '@/components/ViewerProvider'
import { hasSchool } from '@/features/schools/context'
import type { SchoolChoice } from '@/features/schools/context'
import type { School } from '@/server/storage/schools'

type Props = {
  value: SchoolChoice | null
  schools: readonly School[] | null
  label?: string
  allowAll?: boolean
  onChange(value: SchoolChoice): void
}

function NoSchoolAssignments() {
  const { programOwner } = useViewer()
  return (
    <div>
      <p>
        You&apos;re not assigned to a school yet. Ask a school admin for an
        invite link.
      </p>
      {programOwner && <Link href="/schools">Manage schools</Link>}
    </div>
  )
}

export function SchoolContextSelector({
  value,
  schools,
  onChange,
  allowAll,
  label = 'School',
}: Props) {
  const id = useId()
  if (schools?.length === 0) return <NoSchoolAssignments />
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        className={styles.select}
        value={value ?? ''}
        disabled={schools === null}
        onChange={(event) => {
          const next = event.target.value
          if (
            schools &&
            (hasSchool(schools, next) || (next === 'all' && allowAll))
          )
            onChange(next)
        }}
      >
        {value === null && (
          <option value="" disabled>
            Choose a school
          </option>
        )}
        {allowAll && <option value="all">All schools</option>}
        {schools
          ?.filter((school) => school.id !== 'all')
          .map((school) => (
            <option key={school.id} value={school.id}>
              {school.name}
            </option>
          ))}
      </select>
    </div>
  )
}
