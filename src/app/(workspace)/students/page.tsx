import { StudentList } from '@/features/students/StudentList'
import { Suspense } from 'react'

export default function StudentsPage() {
  return (
    <Suspense fallback={null}>
      <StudentList />
    </Suspense>
  )
}
