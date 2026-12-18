import { notFound } from 'next/navigation'
import { SchoolsPage } from '@/features/schools/SchoolsPage'
import { getViewer } from '@/server/auth'

export default async function Page() {
  const viewer = await getViewer()
  if (!viewer?.programOwner) notFound()
  return <SchoolsPage />
}
