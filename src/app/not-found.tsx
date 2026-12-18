'use client'

import { Panel } from '@/components/ui/Panel'

import { ButtonLink } from '@/components/ButtonLink'
import { PageHeader } from '@/components/PageHeader'
import styles from './not-found.module.css'

const NotFoundPage = () => {
  return (
    <div className={styles.page}>
      <PageHeader
        title="We couldn't find that page"
        description="The link may be out of date, or the page may have moved."
      />
      <Panel>
        <ButtonLink href="/" variant="primary">
          Return to this week
        </ButtonLink>
      </Panel>
    </div>
  )
}

export default NotFoundPage
