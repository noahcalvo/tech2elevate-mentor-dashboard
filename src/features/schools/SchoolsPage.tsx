'use client'

import { useId, useRef, useState } from 'react'
import { PageHeader } from '@/components/PageHeader'
import { EmptyState, InlineError, LoadingState } from '@/components/states'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { Panel } from '@/components/ui/Panel'
import { Table } from '@/components/ui/Table'
import { TextInput } from '@/components/ui/TextInput'
import { TextLink } from '@/components/ui/TextLink'
import { InviteLinkResult } from '@/features/invites/InviteLinkResult'
import type { School, SchoolSummary } from '@/server/storage/schools'
import { AdminFormDialog } from './AdminFormDialog'
import { changeSchoolData, useAdminList } from './adminRequests'
import { hasLostAccess, NoPermission } from './NoPermission'
import styles from './AdminPages.module.css'

const path = '/api/program/schools'

export function SchoolsPage() {
  const { result, retry, update, deny } = useAdminList<SchoolSummary>(
    path,
    'Unable to load schools. Try again.',
  )
  const [creating, setCreating] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  const nameId = useId()

  async function createSchool(form: FormData) {
    const response = await changeSchoolData(
      path,
      'POST',
      'Unable to create school. Try again.',
      {
        name: String(form.get('name')).trim(),
      },
    ).catch(async (error: unknown) => {
      if (await hasLostAccess(path)) deny()
      throw error
    })
    const {
      school,
      adminInvite,
    }: { school: School; adminInvite: { url: string } } = await response.json()
    update((rows) =>
      [
        ...rows,
        { id: school.id, name: school.name, adminCount: 0, studentCount: 0 },
      ].sort(
        (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
      ),
    )
    return <InviteLinkResult url={adminInvite.url} />
  }

  if (result.kind === 'denied') return <NoPermission />
  return (
    <div className={styles.page}>
      <PageHeader
        title="Schools"
        description="View program schools and their admin and student counts."
        action={
          result.kind === 'ready' && (
            <Button ref={opener} onClick={() => setCreating(true)}>
              Create school
            </Button>
          )
        }
      />
      {result.kind === 'loading' && <LoadingState label="Loading schools…" />}
      {result.kind === 'error' && (
        <InlineError message={result.message} onRetry={retry} />
      )}
      {result.kind === 'ready' &&
        (result.rows.length ? (
          <Panel className={styles.tablePanel}>
            <Table caption="Program schools" className={styles.schoolsTable}>
              <thead>
                <tr>
                  <th scope="col">School</th>
                  <th scope="col">Admins</th>
                  <th scope="col">Students</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((school) => (
                  <tr key={school.id}>
                    <th scope="row">
                      <TextLink
                        href={`/schools/${encodeURIComponent(school.id)}/people`}
                      >
                        {school.name}
                      </TextLink>
                    </th>
                    <td>{school.adminCount}</td>
                    <td>{school.studentCount}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Panel>
        ) : (
          <EmptyState>No schools have been created yet.</EmptyState>
        ))}
      {creating && (
        <AdminFormDialog
          title="Create school"
          returnFocusRef={opener}
          onSubmit={createSchool}
          onClose={() => setCreating(false)}
        >
          <Field id={nameId} label="School name">
            <TextInput name="name" required maxLength={120} />
          </Field>
        </AdminFormDialog>
      )}
    </div>
  )
}
