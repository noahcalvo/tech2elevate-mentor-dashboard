import { Suspense } from 'react'

import { ThisWeek } from '@/features/overview/ThisWeek'

const HomePage = () => (
  <Suspense>
    <ThisWeek />
  </Suspense>
)

export default HomePage
