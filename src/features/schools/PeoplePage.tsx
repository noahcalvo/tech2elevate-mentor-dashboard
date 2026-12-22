'use client'

import { useId, useRef, useState } from 'react'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { PageHeader } from '@/components/PageHeader'
import { EmptyState, InlineError, LoadingState } from '@/components/states'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { Panel } from '@/components/ui/Panel'
import { Select } from '@/components/ui/Select'
import { Table } from '@/components/ui/Table'
import { useViewer } from '@/components/ViewerProvider'
import { InviteLinkResult } from '@/features/invites/InviteLinkResult'
import type { Member } from '@/server/storage/memberships'
import type { SchoolRole } from '@/server/auth'
import { AdminFormDialog } from './AdminFormDialog'
import { changeSchoolData, useAdminList } from './adminRequests'
import { hasLostAccess, NoPermission } from './NoPermission'
import { PendingInvitesTable, type InviteRow } from './PendingInvitesTable'
import styles from './AdminPages.module.css'

type MemberRow = Omit<Member, 'lastSignInAt' | 'addedAt'> & {
  lastSignInAt: string | null
  addedAt: string
}
type Action =
  | { kind: 'role'; member: MemberRow }
  | { kind: 'remove'; member: MemberRow }
  | { kind: 'invite' }
  | { kind: 'cancel-invite'; invite: InviteRow }
type DestructiveAction = Extract<Action, { kind: 'remove' | 'cancel-invite' }>
const groups = [
  { role: 'admin', label: 'Admins' },
  { role: 'mentor', label: 'Mentors' },
] as const
const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' })
const memberName = (member: MemberRow) =>
  member.displayName?.trim() || member.githubLogin

export function PeoplePage({
  schoolId,
  schoolName,
}: {
  schoolId: string
  schoolName: string
}) {
  const viewer = useViewer()
  const schoolPath = `/api/schools/${encodeURIComponent(schoolId)}`
  const path = `${schoolPath}/members`
  const invitesPath = `${schoolPath}/invites`
  const { result, retry, update, deny } = useAdminList<MemberRow>(
    path,
    'Unable to load people. Try again.',
  )
  const invites = useAdminList<InviteRow>(
    invitesPath,
    'Unable to load pending invites. Try again.',
  )
  const [action, setAction] = useState<Action | null>(null)
  const [removeError, setRemoveError] = useState('')
  const [removing, setRemoving] = useState(false)
  const listRegion = useRef<HTMLDivElement>(null)
  const inviteButton = useRef<HTMLButtonElement>(null)
  const opener = useRef<HTMLElement>(null)
  const roleId = useId()
  const pendingId = useId()

  function lostManagementAccess(member: MemberRow, nextRole?: SchoolRole) {
    return (
      member.githubLogin.toLowerCase() === viewer.login.toLowerCase() &&
      !viewer.programOwner &&
      nextRole !== 'admin'
    )
  }

  async function changePeople(...request: Parameters<typeof changeSchoolData>) {
    try {
      return await changeSchoolData(...request)
    } catch (error) {
      if (await hasLostAccess(path)) deny()
      throw error
    }
  }

  async function save(member: MemberRow, form: FormData) {
    const role = String(form.get('role'))
    if (role === member.role) return
    const response = await changePeople(
      `${path}/${encodeURIComponent(member.userId)}`,
      'PATCH',
      'Unable to change role. Try again.',
      { role },
    )
    const saved: MemberRow = await response.json()
    if (lostManagementAccess(saved, saved.role)) {
      deny()
      return
    }
    opener.current = listRegion.current // The row moves to a different role group.
    update((rows) => [
      ...rows.filter(({ userId }) => userId !== saved.userId),
      saved,
    ])
  }

  async function createInvite(form: FormData) {
    const response = await changePeople(
      invitesPath,
      'POST',
      'Unable to create an invite. Try again.',
      {
        role: String(form.get('role')),
      },
    )
    const { invite, url }: { invite: InviteRow; url: string } =
      await response.json()
    invites.update((rows) => [invite, ...rows])
    return <InviteLinkResult url={url} />
  }

  async function remove(action: DestructiveAction) {
    if (removing) return
    const isInvite = action.kind === 'cancel-invite'
    const endpoint = isInvite
      ? `${invitesPath}/${encodeURIComponent(action.invite.id)}`
      : `${path}/${encodeURIComponent(action.member.userId)}`
    const fallback = isInvite
      ? 'Unable to cancel invite. Try again.'
      : 'Unable to remove person. Try again.'
    setRemoving(true)
    setRemoveError('')
    try {
      await changePeople(endpoint, 'DELETE', fallback)
      if (isInvite) {
        opener.current = inviteButton.current ?? listRegion.current
        invites.update((rows) =>
          rows.filter(({ id }) => id !== action.invite.id),
        )
      } else {
        opener.current = listRegion.current
        if (lostManagementAccess(action.member)) deny()
        else
          update((rows) =>
            rows.filter(({ userId }) => userId !== action.member.userId),
          )
      }
      setAction(null)
    } catch (error) {
      setRemoveError(error instanceof Error ? error.message : fallback)
    } finally {
      setRemoving(false)
    }
  }

  if (result.kind === 'denied' || invites.result.kind === 'denied')
    return <NoPermission />
  return (
    <div className={styles.page} ref={listRegion} tabIndex={-1}>
      <PageHeader
        title="People"
        context={schoolName}
        description="Manage the admins and mentors who can access this school."
        action={
          result.kind === 'ready' &&
          invites.result.kind === 'ready' && (
            <Button
              ref={inviteButton}
              onClick={(event) => {
                opener.current = event.currentTarget
                setAction({ kind: 'invite' })
              }}
            >
              Invite someone
            </Button>
          )
        }
      />
      {result.kind === 'loading' && <LoadingState label="Loading people…" />}
      {result.kind === 'error' && (
        <InlineError message={result.message} onRetry={retry} />
      )}
      {result.kind === 'ready' &&
        (result.rows.length ? (
          <Panel className={styles.tablePanel}>
            <p className={styles.scrollHint}>
              Scroll the table to see last sign-in and actions.
            </p>
            <Table
              caption={`People at ${schoolName}`}
              scrollRegionLabel={`People at ${schoolName}`}
              className={styles.peopleTable}
            >
              <thead>
                <tr>
                  <th scope="col">Person</th>
                  <th scope="col">Role</th>
                  <th scope="col">Last sign-in</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              {groups.map(({ role, label }) => {
                const rows = result.rows
                  .filter((member) => member.role === role)
                  .sort((a, b) => memberName(a).localeCompare(memberName(b)))
                return (
                  rows.length > 0 && (
                    <tbody key={role} aria-label={label}>
                      <tr>
                        <th
                          colSpan={4}
                          scope="rowgroup"
                          className={styles.group}
                        >
                          {label}
                        </th>
                      </tr>
                      {rows.map((member) => (
                        <tr key={member.userId}>
                          <th scope="row">
                            <div className={styles.person}>
                              <Avatar name={memberName(member)} />
                              <span>
                                {memberName(member)}
                                {member.displayName?.trim() && (
                                  <small>@{member.githubLogin}</small>
                                )}
                              </span>
                            </div>
                          </th>
                          <td>
                            <span className={styles.role}>
                              {role === 'admin' ? 'Admin' : 'Mentor'}
                            </span>
                          </td>
                          <td>
                            {member.lastSignInAt ? (
                              <time dateTime={member.lastSignInAt}>
                                {dateFormat.format(
                                  new Date(member.lastSignInAt),
                                )}
                              </time>
                            ) : (
                              'Never'
                            )}
                          </td>
                          <td>
                            <div className={styles.actions}>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={(event) => {
                                  opener.current = event.currentTarget
                                  setAction({ kind: 'role', member })
                                }}
                              >
                                Change role
                              </Button>
                              <Button
                                variant="quiet"
                                size="sm"
                                onClick={(event) => {
                                  opener.current = event.currentTarget
                                  setRemoveError('')
                                  setAction({ kind: 'remove', member })
                                }}
                              >
                                Remove
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  )
                )
              })}
            </Table>
          </Panel>
        ) : (
          <EmptyState>No people have been added to this school.</EmptyState>
        ))}
      <section className={styles.pendingInvites} aria-labelledby={pendingId}>
        <h2 id={pendingId}>Pending invites</h2>
        {invites.result.kind === 'loading' && (
          <LoadingState label="Loading pending invites…" />
        )}
        {invites.result.kind === 'error' && (
          <InlineError
            message={invites.result.message}
            onRetry={invites.retry}
          />
        )}
        {invites.result.kind === 'ready' && (
          <PendingInvitesTable
            rows={invites.result.rows}
            onCancel={(invite, trigger) => {
              opener.current = trigger
              setRemoveError('')
              setAction({ kind: 'cancel-invite', invite })
            }}
          />
        )}
      </section>
      {action?.kind === 'invite' && (
        <AdminFormDialog
          title="Invite someone"
          submitLabel="Create invite link"
          returnFocusRef={opener}
          onSubmit={createInvite}
          onClose={() => setAction(null)}
        >
          <Field id={roleId} label="Role">
            <Select name="role" defaultValue="mentor">
              <option value="mentor">Mentor</option>
              <option value="admin">Admin</option>
            </Select>
          </Field>
        </AdminFormDialog>
      )}
      {action?.kind === 'role' && (
        <AdminFormDialog
          title={`Change role for ${memberName(action.member)}`}
          submitLabel="Save role"
          returnFocusRef={opener}
          onSubmit={(form) => save(action.member, form)}
          onClose={() => setAction(null)}
        >
          <Field id={roleId} label="Role">
            <Select name="role" defaultValue={action.member.role}>
              <option value="mentor">Mentor</option>
              <option value="admin">Admin</option>
            </Select>
          </Field>
        </AdminFormDialog>
      )}
      {action?.kind === 'remove' && (
        <ConfirmDialog
          isOpen
          heading={`Remove ${memberName(action.member)} from ${schoolName}?`}
          confirmLabel="Remove"
          tone="destructive"
          error={removeError}
          isBusy={removing}
          returnFocusRef={opener}
          onConfirm={() => void remove(action)}
          onCancel={() => setAction(null)}
        >
          <p>
            They will no longer have access to this school. Existing records are
            preserved.
          </p>
        </ConfirmDialog>
      )}
      {action?.kind === 'cancel-invite' && (
        <ConfirmDialog
          isOpen
          heading="Cancel invite?"
          confirmLabel="Cancel invite"
          cancelLabel="Keep invite"
          tone="destructive"
          error={removeError}
          isBusy={removing}
          returnFocusRef={opener}
          onConfirm={() => void remove(action)}
          onCancel={() => setAction(null)}
        >
          <p>Anyone with this link will no longer be able to use it.</p>
        </ConfirmDialog>
      )}
    </div>
  )
}
