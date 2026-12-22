import { expect, test } from './fixtures'
import { screenshotDeck, students } from './seed-data'

import type { Page } from '@playwright/test'

const heading = (page: Page, name: string) =>
  page.getByRole('heading', { level: 1, name, exact: true })

const sideLink = (page: Page, name: string) =>
  page
    .getByRole('navigation', { name: 'Primary Navigation' })
    .getByRole('link', { name, exact: true })

/** Open Overview and wait for fetched content, which proves it has hydrated. */
async function openOverview(page: Page) {
  await page.goto('/')
  await expect(page.getByText('Currently teaching')).toBeVisible()
}

/** Hold the student's record so the loading heading stays until released. */
async function holdStudent(page: Page) {
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(`**/api/students/${students.maple.id}`, async (route) => {
    await held
    await route.continue()
  })
  return release
}

test.beforeEach(({ signInAs }) => signInAs('mentor'))

test('following links focuses each new page heading', async ({ page }) => {
  await openOverview(page)
  await expect(heading(page, 'Overview')).toBeVisible()
  await expect(page.locator('body')).toBeFocused()

  for (const name of ['Students', 'Curriculum', 'Teach', 'Overview']) {
    await sideLink(page, name).focus()
    await page.keyboard.press('Enter')
    await expect(heading(page, name)).toBeFocused()
  }

  await page.goBack()
  await expect(heading(page, 'Teach')).toBeFocused()
})

test('query string changes keep focus on the control', async ({ page }) => {
  await openOverview(page)
  await sideLink(page, 'Students').click()
  await expect(heading(page, 'Students')).toBeFocused()

  const status = page.getByRole('combobox', { name: 'Status' })
  await status.focus()
  await status.selectOption('complete')
  await expect(page).toHaveURL(/status=complete/)
  await expect(status).toBeFocused()

  const progress = page.getByRole('tab', { name: 'Progress' })
  await progress.click()
  await expect(page).toHaveURL(/view=progress/)
  await expect(progress).toBeFocused()
})

test('hash links do not focus the page heading', async ({ page }) => {
  await openOverview(page)
  await sideLink(page, 'Curriculum').click()
  await expect(heading(page, 'Curriculum')).toBeFocused()
  await page.locator('main a[href="/curriculum/week-1"]').first().click()
  await expect(page).toHaveURL(/\/curriculum\/week-1$/)
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await page.getByRole('link', { name: 'Mentor guide' }).click()
  await expect(page).toHaveURL(/\/curriculum#mentor-guide$/)
  await expect(heading(page, 'Curriculum')).toBeVisible()
  await expect(page.locator('#mentor-guide-content')).toBeVisible()
  await expect(heading(page, 'Curriculum')).not.toBeFocused()
})

test.describe('narrow navigation dialog', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('focuses the heading after following a link', async ({ page }) => {
    await page.goto('/')
    const documents: string[] = []
    page.on('request', (request) => {
      if (request.isNavigationRequest()) documents.push(request.url())
    })
    await page.getByRole('button', { name: 'Menu' }).click()
    await sideLink(page, 'Students').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(heading(page, 'Students')).toBeFocused()
    expect(documents).toEqual([])
  })

  for (const [gesture, options] of [
    ['modifier', { modifiers: ['ControlOrMeta'] }],
    ['middle', { button: 'middle' }],
  ] as const)
    test(`opens a link in a new tab with a ${gesture} click`, async ({
      page,
      context,
    }) => {
      await page.goto('/')
      await page.getByRole('button', { name: 'Menu' }).click()
      const opened = context.waitForEvent('page')
      await sideLink(page, 'Students').click(options)
      const tab = await opened
      await expect(tab).toHaveURL(/\/students$/)
      await expect(heading(tab, 'Students')).toBeVisible()
      await expect(page).toHaveURL(/:3100\/$/)
      await expect(page.getByRole('dialog')).toBeVisible()
    })

  test('asks before a link discards unsaved changes', async ({ page }) => {
    await page.goto(`/students/${students.maple.id}?lesson=week-1`)
    const choice = page.getByRole('radio', { name: 'Developing' })
    // Styled radios hide the native input, so choose it by keyboard.
    await choice.focus()
    await page.keyboard.press('Space')
    await expect(choice).toBeChecked()
    await page.getByRole('button', { name: 'Menu' }).click()
    await sideLink(page, 'Students').click()
    const confirm = page.getByRole('dialog', {
      name: 'Discard unsaved changes?',
    })
    await confirm.getByRole('button', { name: 'Stay' }).click()
    await expect(confirm).toHaveCount(0)
    await expect(page).toHaveURL(/\/students\/avery-meadow\?lesson=week-1/)
    await page.getByRole('button', { name: 'Close navigation' }).click()
    await expect(choice).toBeChecked()

    await page.getByRole('button', { name: 'Menu' }).click()
    await sideLink(page, 'Students').click()
    await confirm.getByRole('button', { name: 'Discard changes' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(heading(page, 'Students')).toBeFocused()
  })

  test('focuses the heading after following the logo link', async ({
    page,
  }) => {
    await page.goto('/students')
    await page.getByRole('button', { name: 'Menu' }).click()
    // Unlike the other links, this one stays open until the new page commits.
    const dialog = page.getByRole('dialog', { name: 'Navigation' })
    await dialog.getByRole('link', { name: 'tech2elevate' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(heading(page, 'Overview')).toBeFocused()
  })

  test('focuses the menu button after closing without navigating', async ({
    page,
  }) => {
    await page.goto('/')
    const menu = page.getByRole('button', { name: 'Menu' })
    const dialog = page.getByRole('dialog', { name: 'Navigation' })
    await menu.click()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(menu).toBeFocused()

    await menu.click()
    await dialog.getByRole('button', { name: 'Close navigation' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(menu).toBeFocused()
  })
})

test('a student page moves focus from the loading heading to the name', async ({
  page,
}) => {
  const release = await holdStudent(page)
  await page.goto('/students')
  await page.getByRole('link', { name: students.maple.name }).click()
  await expect(heading(page, 'Loading student')).toBeFocused()
  release()
  await expect(heading(page, students.maple.name)).toBeFocused()
})

test('a student page does not take focus back once the user has moved', async ({
  page,
}) => {
  const release = await holdStudent(page)
  await page.goto('/students')
  await page.getByRole('link', { name: students.maple.name }).click()
  await expect(heading(page, 'Loading student')).toBeFocused()
  const link = sideLink(page, 'Curriculum')
  await link.focus()
  release()
  await expect(heading(page, students.maple.name)).toBeVisible()
  await expect(link).toBeFocused()
})

test('leaving the stage focuses the Teach heading', async ({ page }) => {
  await page.goto(`/present/${screenshotDeck.id}`)
  await expect(heading(page, screenshotDeck.name)).not.toBeFocused()
  await page.getByRole('link', { name: 'Exit' }).click()
  await expect(heading(page, 'Teach')).toBeFocused()
})
