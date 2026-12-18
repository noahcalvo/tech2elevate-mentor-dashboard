import { Suspense } from 'react'
import { PresentPage } from '@/features/present/PresentPage'

export const metadata = { title: 'Present | tech2elevate' }

export default function Page() {
  return (
    <Suspense fallback={null}>
      <PresentPage />
    </Suspense>
  )
}
