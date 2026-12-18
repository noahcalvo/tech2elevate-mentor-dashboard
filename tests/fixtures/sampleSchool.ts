import type { RosterRows } from '@/server/storage/schools'

export const sampleSchoolRows: RosterRows = {
  schools: [
    { id: 'school-maple', name: 'Maple Grove', currentLessonId: 'week-4' },
  ],
  students: [
    {
      id: 'avery',
      name: 'Avery Chen',
      mentorName: 'Jordan Rivera',
      schoolId: 'school-maple',
    },
    {
      id: 'maya',
      name: 'Maya Thompson',
      mentorName: 'Jordan Rivera',
      schoolId: 'school-maple',
    },
    {
      id: 'noah',
      name: 'Noah Patel',
      mentorName: 'Sam Okafor',
      schoolId: 'school-maple',
    },
    {
      id: 'sofia',
      name: 'Sofia Martinez',
      mentorName: 'Sam Okafor',
      schoolId: 'school-maple',
    },
    {
      id: 'elijah',
      name: 'Elijah Brooks',
      mentorName: 'Priya Natarajan',
      schoolId: 'school-maple',
    },
    {
      id: 'zoe',
      name: 'Zoe Kim',
      mentorName: 'Priya Natarajan',
      schoolId: 'school-maple',
    },
  ],
  reviews: [
    {
      studentId: 'avery',
      lessonId: 'week-4',
      deliverables: {
        'week-4-product-list': 'present',
        'week-4-render-products': 'not_yet_complete',
        'week-4-replace-hardcoded-cards': 'not_yet_checked',
      },
      understanding: 'developing',
    },
    {
      studentId: 'noah',
      lessonId: 'week-4',
      deliverables: {
        'week-4-product-list': 'present',
        'week-4-render-products': 'present',
        'week-4-replace-hardcoded-cards': 'present',
      },
      understanding: 'confident',
    },
  ],
}
