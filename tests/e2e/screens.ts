// The screens that both the screenshot and the accessibility specs visit.
import { expect } from './fixtures'
import { screenshotDeck, screenshotInviteToken, students } from './seed-data'

import type { accounts } from './seed-data'
import type { Page } from '@playwright/test'

export const routes = [
  { slug: 'home', path: '/', heading: 'Overview' },
  { slug: 'students', path: '/students', heading: 'Students' },
  {
    slug: 'students-progress',
    path: `/students?school=${students.lakeside.schoolId}&view=progress`,
    heading: 'Students',
  },
  {
    slug: 'student',
    path: `/students/${students.maple.id}`,
    heading: students.maple.name,
  },
  { slug: 'curriculum', path: '/curriculum', heading: 'Curriculum' },
  { slug: 'curriculum-week-1', path: '/curriculum/week-1', heading: 'Kickoff' },
  { slug: 'present', path: '/present', heading: 'Teach' },
  { slug: 'upload-deck', path: '/present', heading: 'Teach' },
  {
    slug: 'activate-week',
    path: '/present?school=maple-grove',
    heading: 'Teach',
  },
  { slug: 'people', path: '/schools/maple-grove/people', heading: 'People' },
  {
    slug: 'invite',
    path: `/invite/${screenshotInviteToken}`,
    heading: 'Join Maple Grove on tech2elevate',
  },
  { slug: 'schools', path: '/schools', heading: 'Schools' },
  {
    slug: 'stage',
    path: `/present/${screenshotDeck.id}`,
    heading: screenshotDeck.name,
  },
]

export type Route = (typeof routes)[number]

export const viewports = [
  { width: 1440, height: 1000 },
  { width: 390, height: 844 },
  { width: 320, height: 640 },
]

export const themes = ['light', 'dark'] as const

const signedInAs: Record<string, keyof typeof accounts> = {
  'students-progress': 'otherSchool',
  people: 'admin',
  'activate-week': 'admin',
  schools: 'owner',
}

/**
 * Sign in, open a screen and wait for its content. The `upload-deck` and
 * `activate-week` screens are left with their dialog open.
 */
export async function openScreen(
  page: Page,
  signInAs: (role: keyof typeof accounts) => Promise<void>,
  { slug, path, heading }: Route,
) {
  if (slug !== 'invite') await signInAs(signedInAs[slug] ?? 'mentor')
  await page.goto(path)
  await expect(
    page.getByRole('heading', { level: 1, name: heading }),
  ).toBeVisible()

  if (slug === 'home' || slug === 'students') {
    await expect(
      page.getByRole('link', { name: /Review Avery Meadow/ }),
    ).toBeVisible()
  } else if (slug === 'students-progress') {
    await expect(
      page.getByRole('rowheader', { name: students.lakeside.name }),
    ).toBeVisible()
  } else if (slug === 'student') {
    await expect(
      page.getByRole('heading', { name: '2. What do they understand?' }),
    ).toBeVisible()
  } else if (slug === 'curriculum') {
    await expect(
      page.getByText('Currently teaching', { exact: true }),
    ).toBeVisible()
  } else if (slug === 'curriculum-week-1') {
    await expect(
      page.getByRole('heading', { name: 'What students should build' }),
    ).toBeVisible()
  } else if (slug === 'present') {
    await expect(
      page.getByRole('radio', { name: /Kickoff demo/ }),
    ).toBeChecked()
  } else if (slug === 'people') {
    await expect(
      page.getByRole('rowheader', { name: /Morgan Admin/ }),
    ).toBeVisible()
    await expect(
      page
        .getByRole('table', { name: 'Pending invites' })
        .getByRole('cell', { name: 'Morgan Admin' }),
    ).toBeVisible()
  } else if (slug === 'schools') {
    await expect(
      page.getByRole('rowheader', { name: 'Maple Grove' }),
    ).toBeVisible()
  } else if (slug === 'invite') {
    await expect(
      page.getByText("You've been invited as a mentor."),
    ).toBeVisible()
  } else if (slug === 'stage') {
    await expect(
      page.getByTestId('presenter-stage').locator('canvas'),
    ).toHaveAttribute('data-rendered', 'true')
  }

  if (['present', 'upload-deck', 'activate-week'].includes(slug)) {
    await expect(
      page.getByLabel(`First slide of ${screenshotDeck.name}`),
    ).toHaveAttribute('data-rendered', 'true')
  }

  if (slug === 'upload-deck') {
    await page.getByRole('button', { name: 'Add PDF deck' }).click()
    await expect(
      page.getByRole('dialog', { name: 'Add a slide deck' }),
    ).toBeVisible()
  } else if (slug === 'activate-week') {
    await page.getByRole('button', { name: 'Class settings' }).click()
    const dialog = page.getByRole('dialog', { name: /Class settings/ })
    await dialog
      .getByLabel('Active week for Maple Grove')
      .selectOption('week-2')
    await expect(
      dialog.getByRole('button', {
        name: 'Change active week for Maple Grove',
      }),
    ).toBeVisible()
  }
}
