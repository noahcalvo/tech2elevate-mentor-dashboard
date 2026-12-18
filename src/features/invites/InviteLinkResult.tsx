'use client'

import { useId, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { TextInput } from '@/components/ui/TextInput'

export function InviteLinkResult({ url }: { url: string }) {
  const linkId = useId()
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>(
    'idle',
  )

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url)
      setCopyState('copied')
    } catch {
      setCopyState('failed')
    }
  }

  return (
    <>
      <Field id={linkId} label="Invite link">
        <TextInput value={url} readOnly />
      </Field>
      <p>
        This link works once and expires in 7 days. You won&apos;t be able to
        see it again.
      </p>
      <Button variant="secondary" onClick={() => void copyLink()}>
        {copyState === 'copied' ? 'Copied' : 'Copy link'}
      </Button>
      <span
        role="status"
        className={copyState === 'failed' ? undefined : 'sr-only'}
      >
        {copyState === 'copied'
          ? 'Invite link copied.'
          : copyState === 'failed'
            ? 'Could not copy the link. Copy it from the field above.'
            : ''}
      </span>
    </>
  )
}
