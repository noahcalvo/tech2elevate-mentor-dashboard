import { notFound } from 'next/navigation'
import { NoPermission } from '@/features/schools/NoPermission'
import { PeoplePage } from '@/features/schools/PeoplePage'
import { getViewer } from '@/server/auth'
import { getSchoolStore } from '@/server/storage/runtime'

export default async function Page({
  params,
}: {
  params: Promise<{ schoolId: string }>
}) {
  const { schoolId } = await params
  const viewer = await getViewer()
  if (
    !viewer ||
    (!viewer.programOwner && viewer.memberships.get(schoolId) !== 'admin')
  )
    return <NoPermission />
  const school = await getSchoolStore().getSchool(new Set([schoolId]), schoolId)
  if (!school) notFound()
  return (
    <PeoplePage key={school.id} schoolId={school.id} schoolName={school.name} />
  )
}
