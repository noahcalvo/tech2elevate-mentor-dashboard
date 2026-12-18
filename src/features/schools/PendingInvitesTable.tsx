import { EmptyState } from '@/components/states'
import { Button } from '@/components/ui/Button'
import { Panel } from '@/components/ui/Panel'
import { Table } from '@/components/ui/Table'
import type { PendingInvite } from '@/server/storage/invites'
import styles from './AdminPages.module.css'

export type InviteRow = Omit<PendingInvite, 'createdAt' | 'expiresAt'> & {
  createdAt: string
  expiresAt: string
}

const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' })

export function PendingInvitesTable({
  rows,
  onCancel,
}: {
  rows: InviteRow[]
  onCancel: (invite: InviteRow, opener: HTMLButtonElement) => void
}) {
  if (!rows.length) return <EmptyState>No pending invites.</EmptyState>
  return (
    <Panel className={styles.tablePanel}>
      <Table
        caption={<span className="sr-only">Pending invites</span>}
        scrollRegionLabel="Pending invites table"
        className={styles.inviteTable}
      >
        <thead>
          <tr>
            <th scope="col">Role</th>
            <th scope="col">Created by</th>
            <th scope="col">Created</th>
            <th scope="col">Expires</th>
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((invite) => (
            <tr key={invite.id}>
              <td>
                <span className={styles.role}>
                  {invite.role === 'admin' ? 'Admin' : 'Mentor'}
                </span>
              </td>
              <td>{invite.createdByName}</td>
              <td>
                <time dateTime={invite.createdAt}>
                  {dateFormat.format(new Date(invite.createdAt))}
                </time>
              </td>
              <td>
                <time dateTime={invite.expiresAt}>
                  {dateFormat.format(new Date(invite.expiresAt))}
                </time>
              </td>
              <td>
                <Button
                  variant="quiet"
                  size="sm"
                  onClick={(event) => onCancel(invite, event.currentTarget)}
                >
                  Cancel invite
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </Panel>
  )
}
