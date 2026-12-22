import { ButtonLink } from '@/components/ButtonLink'
import { PageHeader } from '@/components/PageHeader'
import { Panel } from '@/components/ui/Panel'
import styles from './AdminPages.module.css'

// Takes no props so it can't reveal whether a school exists or what it's called.
export function NoPermission() {
  return (
    <div className={styles.page}>
      <PageHeader
        title="You don't have permission to view this page"
        description="If you need access, ask a school admin or a program owner."
      />
      <Panel>
        <ButtonLink href="/" variant="primary">
          Return to this week
        </ButtonLink>
      </Panel>
    </div>
  )
}

// A failed change can also mean a missing row or a conflict, so ask the page's
// own list whether the viewer still has access.
export async function hasLostAccess(listPath: string): Promise<boolean> {
  try {
    const { status } = await fetch(listPath, { cache: 'no-store' })
    return status === 403 || status === 404
  } catch {
    return false
  }
}
