import { notFound } from 'next/navigation'

import { LessonDetail } from '@/features/curriculum/LessonDetail'
import { lessons } from '@/features/curriculum/lessons'

type Params = { params: Promise<{ lessonId: string }> }

export function generateStaticParams() {
  return lessons.map((lesson) => ({ lessonId: lesson.id }))
}

export async function generateMetadata({ params }: Params) {
  const { lessonId } = await params
  const lesson = lessons.find((item) => item.id === lessonId)
  return { title: `${lesson?.title ?? 'Lesson'} | tech2elevate` }
}

export default async function LessonPage({ params }: Params) {
  const { lessonId } = await params
  const lesson = lessons.find((item) => item.id === lessonId)
  if (!lesson) notFound()
  return <LessonDetail lesson={lesson} />
}
