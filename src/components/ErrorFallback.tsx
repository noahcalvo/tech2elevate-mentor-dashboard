import { Button } from '@/components/ui/Button'
import { Panel } from '@/components/ui/Panel'
import styles from './ErrorFallback.module.css'

import { ButtonLink } from './ButtonLink'
import { PageHeader } from './PageHeader'

interface errorProps {
  error: Error & { digest?: string }
  reset: () => void
}

const ErrorFallback = ({ error, reset }: errorProps) => {
  return (
    <div className={styles.page}>
      <PageHeader
        title="Something went wrong on this page"
        description="Please try again, or return to this week."
      />
      <Panel>
        <Button onClick={reset}>Try again</Button>{' '}
        <ButtonLink href="/">Return to this week</ButtonLink>
        {process.env.NODE_ENV === 'development' && (
          <pre className={styles.details}>
            <code>
              Digest: {error.digest}
              {'\n'}
              {error.stack}
            </code>
          </pre>
        )}
      </Panel>
    </div>
  )
}
export default ErrorFallback
