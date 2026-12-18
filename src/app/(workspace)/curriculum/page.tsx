import { Suspense } from 'react'
import { CurriculumOverview } from '@/features/curriculum/CurriculumOverview'

export const metadata = { title: 'Curriculum | tech2elevate' }

export default function CurriculumPage() {
  return (
    <Suspense>
      <CurriculumOverview />
    </Suspense>
  )
}
