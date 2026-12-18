import { signOutAction } from '@/app/sign-in/actions'
import { Button } from '@/components/ui/Button'
import styles from './NoAccess.module.css'

export function NoAccess() {
  return (
    <main className={styles.page}>
      <h1>You don&apos;t have access to tech2elevate</h1>
      <p>Ask a school admin for an invite link.</p>
      <form action={signOutAction}>
        <Button type="submit">Sign out</Button>
      </form>
    </main>
  )
}
