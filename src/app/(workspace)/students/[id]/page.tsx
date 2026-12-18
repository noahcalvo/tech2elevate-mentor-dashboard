import { Suspense } from 'react'

import { StudentReviewPage } from '@/features/students/review/StudentReviewPage'

export default async function StudentPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  return (
    <Suspense>
      <StudentReviewPage id={id} />
    </Suspense>
  )
}
