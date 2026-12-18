import { Button } from '@/components/ui/Button'
import type { SchoolRole } from '@/server/auth'
import styles from './InvitePage.module.css'

type Invitation = {
  schoolName: string
  role: SchoolRole
  action: () => Promise<void>
}

export function InvitePage({ invitation }: { invitation: Invitation | null }) {
  return (
    <main className={styles.page}>
      {invitation ? (
        <>
          <h1>Join {invitation.schoolName} on tech2elevate</h1>
          <p>
            You&apos;ve been invited as{' '}
            {invitation.role === 'admin' ? 'an admin' : 'a mentor'}.
          </p>
          <form action={invitation.action}>
            <Button type="submit">Continue with GitHub</Button>
          </form>
        </>
      ) : (
        <>
          <h1>Invitation unavailable</h1>
          <p>
            This invite link isn&apos;t valid anymore. Ask a school admin for a
            new one.
          </p>
        </>
      )}
    </main>
  )
}
