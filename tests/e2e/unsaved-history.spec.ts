import { expect, test } from './fixtures'
import { students } from './seed-data'

import type { Page } from '@playwright/test'

const student = students.maple

const heading = (page: Page, name: string) =>
  page.getByRole('heading', { level: 1, name, exact: true })

const sideLink = (page: Page, name: string) =>
  page
    .getByRole('navigation', { name: 'Primary Navigation' })
    .getByRole('link', { name, exact: true })

const discardDialog = (page: Page) =>
  page.getByRole('dialog', { name: 'Discard unsaved changes?' })

/**
 * Moves through history as the browser's Back and Forward buttons do (and
 * a long press, for several steps). Unlike `page.goBack()`, it doesn't wait
 * for a navigation that the guard may cancel.
 */
async function browserGo(page: Page, delta: number) {
  const cdp = await page.context().newCDPSession(page)
  const { currentIndex, entries } = await cdp.send('Page.getNavigationHistory')
  await cdp.send('Page.navigateToHistoryEntry', {
    entryId: entries[currentIndex + delta].id,
  })
  await cdp.detach()
}

async function openStudentFromRoster(page: Page) {
  await page.goto('/students')
  await expect(heading(page, 'Students')).toBeVisible()
  await page.getByRole('link', { name: student.name }).click()
  await expect(heading(page, student.name)).toBeVisible()
}

/**
 * Waits for the page to paint once. Pages report unsaved changes in an effect
 * just after the keystroke, sooner than a person could press Back.
 */
async function nextFrame(page: Page) {
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => setTimeout(resolve)),
      ),
  )
}

/** Changes the review without saving it. */
async function changeReview(page: Page) {
  const choice = page.getByRole('radio', { name: 'Developing' }).first()
  // Styled radios hide the native input, so choose it by keyboard.
  await choice.focus()
  await page.keyboard.press('Space')
  await expect(choice).toBeChecked()
  await nextFrame(page)
  return choice
}

/** Waits long enough for a traversal the guard failed to stop to show. */
async function expectToStay(page: Page, url: string) {
  await page.waitForTimeout(300)
  expect(page.url()).toBe(url)
}

test.beforeEach(({ signInAs }) => signInAs('mentor'))

test('Back asks before discarding a review, and Stay keeps it', async ({
  page,
}) => {
  await openStudentFromRoster(page)
  const choice = await changeReview(page)
  const url = page.url()

  await browserGo(page, -1)
  await expect(discardDialog(page)).toBeVisible()
  await expectToStay(page, url)
  await discardDialog(page).getByRole('button', { name: 'Stay' }).click()
  await expect(discardDialog(page)).toHaveCount(0)
  await expectToStay(page, url)
  await expect(choice).toBeChecked()
  await expect(choice).toBeFocused()

  await browserGo(page, -1)
  await discardDialog(page)
    .getByRole('button', { name: 'Discard changes' })
    .click()
  await expect(page).toHaveURL(/\/students$/)
  await expect(heading(page, 'Students')).toBeFocused()

  await browserGo(page, 1)
  await expect(heading(page, student.name)).toBeVisible()
  await expect(
    page.getByRole('radio', { name: 'Developing' }).first(),
  ).not.toBeChecked()
  await expect(discardDialog(page)).toHaveCount(0)
})

test('Forward asks before discarding a review', async ({ page }) => {
  await openStudentFromRoster(page)
  await sideLink(page, 'Curriculum').click()
  await expect(heading(page, 'Curriculum')).toBeFocused()
  await browserGo(page, -1)
  await expect(heading(page, student.name)).toBeVisible()
  const choice = await changeReview(page)
  const url = page.url()

  await browserGo(page, 1)
  await discardDialog(page).getByRole('button', { name: 'Stay' }).click()
  await expectToStay(page, url)
  await expect(choice).toBeChecked()

  await browserGo(page, 1)
  await discardDialog(page)
    .getByRole('button', { name: 'Discard changes' })
    .click()
  await expect(heading(page, 'Curriculum')).toBeFocused()
})

test('a jump of several steps asks once and lands where chosen', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByText('Currently teaching')).toBeVisible()
  await sideLink(page, 'Students').click()
  await expect(heading(page, 'Students')).toBeFocused()
  await page.getByRole('link', { name: student.name }).click()
  await expect(heading(page, student.name)).toBeVisible()
  const choice = await changeReview(page)
  const url = page.url()

  await browserGo(page, -2)
  await discardDialog(page).getByRole('button', { name: 'Stay' }).click()
  await expectToStay(page, url)
  await expect(choice).toBeChecked()

  await browserGo(page, -2)
  await discardDialog(page)
    .getByRole('button', { name: 'Discard changes' })
    .click()
  await expect(heading(page, 'Overview')).toBeFocused()
  await browserGo(page, 1)
  await expect(heading(page, 'Students')).toBeFocused()
})

test('repeated Back without a click in between is still guarded', async ({
  page,
}) => {
  await openStudentFromRoster(page)
  const choice = await changeReview(page)
  const url = page.url()

  // Escape isn't a user activation, so the browser eventually refuses to
  // cancel the traversal and the fallback has to catch it.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await browserGo(page, -1)
    await expect(discardDialog(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(discardDialog(page)).toHaveCount(0)
  }
  await expectToStay(page, url)
  await expect(choice).toBeChecked()
  await expect(heading(page, student.name)).toBeVisible()
})

test('Back asks before discarding unsaved student record edits', async ({
  page,
}) => {
  await openStudentFromRoster(page)
  await page.getByRole('tab', { name: 'Record' }).click()
  await page.getByRole('button', { name: 'Edit student' }).click()
  const mentor = page.getByRole('textbox', { name: 'Assigned mentor' })
  await mentor.fill('Synthetic Mentor')
  await nextFrame(page)
  const url = page.url()

  await browserGo(page, -1)
  await discardDialog(page).getByRole('button', { name: 'Stay' }).click()
  await expectToStay(page, url)
  await expect(mentor).toHaveValue('Synthetic Mentor')
})

test('Back and Forward work as before without unsaved changes', async ({
  page,
}) => {
  await page.goto('/students')
  const search = page.getByRole('searchbox').first()
  await search.fill('Avery')
  await expect(page).toHaveURL(/q=Avery/)
  await page.getByRole('link', { name: student.name }).click()
  await expect(heading(page, student.name)).toBeFocused()

  await page.goBack()
  await expect(heading(page, 'Students')).toBeFocused()
  await expect(page).toHaveURL(/q=Avery/)
  await expect(search).toHaveValue('Avery')
  await page.goForward()
  await expect(heading(page, student.name)).toBeFocused()
  await expect(discardDialog(page)).toHaveCount(0)
})

test('reload still uses the browser prompt', async ({ page }) => {
  const prompts: string[] = []
  page.on('dialog', (dialog) => {
    prompts.push(dialog.type())
    void dialog.dismiss()
  })
  await openStudentFromRoster(page)
  const choice = await changeReview(page)
  const url = page.url()

  // Dismissing the prompt cancels the reload, so it never finishes.
  await page.reload({ timeout: 2000 }).catch(() => null)
  expect(prompts).toEqual(['beforeunload'])
  await expectToStay(page, url)
  await expect(choice).toBeChecked()
  await expect(discardDialog(page)).toHaveCount(0)
})
