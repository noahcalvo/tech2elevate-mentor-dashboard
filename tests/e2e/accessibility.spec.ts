import AxeBuilder from '@axe-core/playwright'

import { expect, test } from './fixtures'
import { openScreen, routes, themes, viewports } from './screens'
import { students } from './seed-data'

import type { Page } from '@playwright/test'

test.describe.configure({ timeout: 60_000 })

// WCAG 2.0, 2.1 and 2.2, levels A and AA.
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa']

// The one exception. The account button's initials are a visual shorthand for
// the full name shown next to them, and that full name is the button's
// accessible name, so voice control works with the name people read. It covers
// one rule on one button, and lapses if the name shown and announced differ.
function isAccountButton(element: Element) {
  return (
    element.matches(
      ':is(aside, dialog) form + div > button[aria-haspopup="menu"]',
    ) &&
    element.querySelector(':scope > span:not([role="img"])')?.textContent ===
      element.getAttribute('aria-label')
  )
}

async function isExcepted(page: Page, rule: string, target: string) {
  return (
    rule === 'label-content-name-mismatch' &&
    (await page.locator(target).evaluate(isAccountButton))
  )
}

/** One line per failing element, so a CI log says where to look. */
async function violations(page: Page, screen: string) {
  const theme = await page.evaluate(() =>
    matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
  )
  const where = `${screen} | ${theme} | ${page.viewportSize()!.width}px`
  const results = await new AxeBuilder({ page }).withTags(tags).analyze()
  const lines: string[] = []
  for (const { id, help, nodes } of results.violations) {
    for (const node of nodes) {
      const target = node.target.join(' ')
      if (!(await isExcepted(page, id, target)))
        lines.push(`${where} | ${id} | ${target} | ${help}`)
    }
  }
  return lines
}

async function expectNoViolations(page: Page, screen: string) {
  // Next.js can stream the title in after the content, then move it.
  await expect(page, `${screen} has no title`).toHaveTitle(/\S/)
  expect(await violations(page, screen)).toEqual([])
}

test('the account button exception covers only that rule on that button', async ({
  page,
}) => {
  const button = (id: string) => `
    <form></form>
    <div>
      <button id="${id}" aria-haspopup="menu" aria-label="Casey Mentor"
        style="color: #ccc; background: #fff">
        <span role="img" aria-label="Casey Mentor">CM</span>
        <span>Casey Mentor</span>
      </button>
    </div>`
  await page.setContent(`<!doctype html>
    <html lang="en"><title>Exception</title>
      <aside>${button('account')}</aside>
      <main>${button('elsewhere')}</main>
    </html>`)

  const found = (await violations(page, 'exception')).join('\n')
  expect(found).toContain('label-content-name-mismatch | #elsewhere')
  expect(found).not.toContain('label-content-name-mismatch | #account')
  expect(found).toContain('color-contrast | #account')
})

test('the check reports violations with their screen, theme, width, rule and element', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.setContent(`<!doctype html>
    <html lang="en"><title>Broken</title>
      <main>
        <p id="faint" style="color: #ccc; background: #fff">Faint text</p>
        <input id="unnamed" />
        <button id="tiny" style="width: 10px; height: 10px; padding: 0">a</button
        ><button style="width: 10px; height: 10px; padding: 0">b</button>
      </main>
    </html>`)

  const found = await violations(page, 'broken')
  for (const expected of [
    'color-contrast | #faint',
    'label | #unnamed',
    'target-size | #tiny',
  ]) {
    expect(found).toContainEqual(
      expect.stringContaining(`broken | dark | 320px | ${expected}`),
    )
  }
})

// The widest and narrowest sizes the app supports.
const checkedViewports = viewports.filter(({ width }) => width !== 390)

for (const viewport of checkedViewports) {
  for (const colorScheme of themes) {
    test.describe(`${viewport.width}px ${colorScheme}`, () => {
      test.use({ viewport, colorScheme })

      for (const route of routes) {
        test(`${route.slug} has no violations`, async ({ page, signInAs }) => {
          await openScreen(page, signInAs, route)
          await expectNoViolations(page, route.slug)
        })
      }

      async function expectCheckedDialog(page: Page, name: string | RegExp) {
        await expect(page.getByRole('dialog', { name })).toBeVisible()
        await expectNoViolations(page, `dialog ${name}`)
      }

      if (viewport.width < 1440) {
        test('the navigation menu has no violations', async ({
          page,
          signInAs,
        }) => {
          await signInAs('owner')
          await page.goto('/schools')
          await page.getByRole('button', { name: 'Menu', exact: true }).click()
          await expectCheckedDialog(page, 'Navigation')
        })
      }

      test('the archived students dialog has no violations', async ({
        page,
        signInAs,
      }) => {
        // Listed from a stub, so no seeded student has to be archived.
        await page.route('**/api/students/archived*', (route) =>
          route.fulfill({ json: [students.maple] }),
        )
        await signInAs('mentor')
        await page.goto(`/students?school=${students.maple.schoolId}`)
        await page.getByRole('button', { name: 'Archived students' }).click()
        await expect(
          page.getByRole('button', { name: `Restore ${students.maple.name}` }),
        ).toBeVisible()
        await expectCheckedDialog(page, 'Archived students')
      })

      test('the student record and its dialogs have no violations', async ({
        page,
        signInAs,
      }) => {
        await signInAs('mentor')
        await page.goto(`/students/${students.maple.id}`)
        await page.getByRole('tab', { name: 'Progress' }).click()
        await expect(
          page.getByRole('heading', { name: 'Lesson progress' }),
        ).toBeVisible()
        await expectNoViolations(page, 'student progress tab')
        await page.getByRole('tab', { name: 'Record' }).click()
        await expect(
          page.getByRole('heading', { name: 'Student details' }),
        ).toBeVisible()
        await expectNoViolations(page, 'student record tab')

        await page.getByRole('button', { name: 'Archive student' }).click()
        await expectCheckedDialog(page, `Archive ${students.maple.name}?`)
        await page.keyboard.press('Escape')

        await page.getByRole('button', { name: 'Edit student' }).click()
        await page.getByLabel('Student name').fill('Unsaved Name')
        await expect(page.getByLabel('Student name')).toHaveValue(
          'Unsaved Name',
        )
        await expectNoViolations(page, 'student edit form')
        await page
          .getByRole('navigation', { name: /breadcrumb/i })
          .getByRole('link', { name: 'Students' })
          .filter({ visible: true })
          .first()
          .click()
        await expectCheckedDialog(page, 'Discard unsaved changes?')
      })

      test('the People dialogs have no violations', async ({
        page,
        signInAs,
      }) => {
        await signInAs('admin')
        await page.goto('/schools/maple-grove/people')
        await page.getByRole('button', { name: 'Invite someone' }).click()
        await expectCheckedDialog(page, 'Invite someone')
        await page.keyboard.press('Escape')
        await page
          .getByRole('row', { name: /Casey Mentor/ })
          .getByRole('button', { name: 'Remove' })
          .click()
        await expectCheckedDialog(page, /^Remove Casey Mentor/)
      })

      test('the Create school dialog has no violations', async ({
        page,
        signInAs,
      }) => {
        await signInAs('owner')
        await page.goto('/schools')
        await page.getByRole('button', { name: 'Create school' }).click()
        await expectCheckedDialog(page, 'Create school')
      })
    })
  }
}
