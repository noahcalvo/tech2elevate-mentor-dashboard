import { Client } from 'pg'

import { expect, test } from './fixtures'
import { accounts, demoPdf, screenshotInviteToken, students } from './seed-data'
import { mintSessionCookie } from './session'

const invalidInviteMessage =
  "This invite link isn't valid anymore. Ask a school admin for a new one."

test('an admin invites a mentor by link, who signs up and sees only that school', async ({
  page,
  browser,
  context,
  signInAs,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await signInAs('admin')
  await page.goto('/schools/maple-grove/people')
  await page.getByRole('button', { name: 'Invite someone' }).click()
  const dialog = page.getByRole('dialog', { name: 'Invite someone' })
  await expect(dialog.getByRole('combobox', { name: 'Role' })).toHaveValue(
    'mentor',
  )
  const created = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname === '/api/schools/maple-grove/invites',
  )
  await dialog.getByRole('button', { name: 'Create invite link' }).click()
  expect((await created).status()).toBe(201)
  const link = dialog.getByRole('textbox', { name: 'Invite link' })
  await expect(link).toHaveValue(/\/invite\/[A-Za-z0-9_-]{43}$/)
  const url = new URL(await link.inputValue())
  await dialog.getByRole('button', { name: 'Copy link' }).click()
  await expect(dialog.getByRole('button', { name: 'Copied' })).toBeVisible()

  const invitee = await browser.newContext({ baseURL: url.origin })
  try {
    const join = await invitee.newPage()
    await join.goto(url.href)
    await expect(
      join.getByRole('heading', { name: 'Join Maple Grove on tech2elevate' }),
    ).toBeVisible()
    await expect(
      join.getByText("You've been invited as a mentor."),
    ).toBeVisible()
    await expect(
      join.getByRole('navigation', { name: 'Primary Navigation' }),
    ).toHaveCount(0)
    await join.route('https://github.com/**', (route) => route.abort())
    const github = join.waitForRequest('https://github.com/**')
    await join.getByRole('button', { name: 'Continue with GitHub' }).click()
    await github

    const inviteCookie = (await invitee.cookies()).find(
      ({ name }) => name === 'invite_token',
    )
    expect(inviteCookie).toMatchObject({
      value: url.pathname.split('/').at(-1),
      httpOnly: true,
    })

    // The aborted OAuth navigation can still commit an error page. Use a new
    // tab in the same context so that it cannot interrupt invite acceptance.
    await join.close()
    await invitee.addCookies([
      await mintSessionCookie({
        githubId: 900005,
        login: 'new-mentor',
        name: 'New Mentor',
      }),
    ])
    const enrolled = await invitee.newPage()
    await enrolled.goto('/invite/accept')
    await expect(enrolled).toHaveURL(/\/\?school=maple-grove$/)
    await expect(
      enrolled.getByRole('heading', { name: 'Overview' }),
    ).toBeVisible()
    await expect(
      enrolled.getByRole('combobox', { name: 'School' }).getByRole('option'),
    ).toHaveText(['Maple Grove'])
    expect(
      (await invitee.cookies()).some(({ name }) => name === 'invite_token'),
    ).toBe(false)

    await enrolled.goto('/students')
    await expect(
      enrolled.getByRole('row', { name: /Avery Meadow/ }),
    ).toBeVisible()
    await expect(
      enrolled.getByRole('row', { name: /Robin Brook/ }),
    ).toHaveCount(0)

    await enrolled.goto(url.href)
    await expect(enrolled.getByText(invalidInviteMessage)).toBeVisible()
  } finally {
    await invitee.close()
  }
})

test('a program owner creates a school and gets an admin invite link', async ({
  page,
  signInAs,
}) => {
  await signInAs('owner')
  await page.goto('/schools')
  await page.getByRole('button', { name: 'Create school' }).click()
  const dialog = page.getByRole('dialog', { name: 'Create school' })
  await dialog.getByRole('textbox', { name: 'School name' }).fill('Cedar Hill')
  await dialog.getByRole('button', { name: 'Create school' }).click()
  const link = dialog.getByRole('textbox', { name: 'Invite link' })
  await expect(link).toHaveValue(/\/invite\/[A-Za-z0-9_-]{43}$/)
  const url = await link.inputValue()
  await dialog.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByRole('link', { name: 'Cedar Hill' })).toBeVisible()
  await page.goto(url)
  await expect(
    page.getByRole('heading', { name: 'Join Cedar Hill on tech2elevate' }),
  ).toBeVisible()
  await expect(page.getByText("You've been invited as an admin.")).toBeVisible()
})

test('a mentor cannot create invites', async ({ page, signInAs }) => {
  await signInAs('mentor')
  await page.goto('/schools/maple-grove/people')
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: "You don't have permission to view this page",
    }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Invite someone' }),
  ).toHaveCount(0)
  const result = await page.request.post('/api/schools/maple-grove/invites', {
    data: { role: 'mentor' },
  })
  expect(result.status()).toBe(403)
})

test('an existing member sees the Overview note without using up the invite', async ({
  page,
  context,
  signInAs,
  baseURL,
}) => {
  await signInAs('mentor')
  await context.addCookies([
    { name: 'invite_token', value: screenshotInviteToken, url: baseURL },
  ])
  await page.goto('/invite/accept')
  await expect(page).toHaveURL(/\/\?school=maple-grove&invite=already-member$/)
  await expect(
    page.getByText('You are already a member of this school.'),
  ).toBeVisible()
  await page.goto(`/invite/${screenshotInviteToken}`)
  await expect(
    page.getByRole('heading', { name: 'Join Maple Grove on tech2elevate' }),
  ).toBeVisible()
})

test('signed-out visitors land on the sign-in page', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/sign-in(?:\?|$)/)
  await expect(
    page.getByRole('heading', { name: 'Sign in to tech2elevate' }),
  ).toBeVisible()
})

test('a mentor sees only Maple Grove students and gets not-found for a Lakeside student URL', async ({
  page,
  signInAs,
}) => {
  await signInAs('mentor')
  await page.goto('/students')
  await expect(page.getByRole('row', { name: /Avery Meadow/ })).toBeVisible()
  await expect(page.getByRole('row', { name: /Robin Brook/ })).toHaveCount(0)

  // The current detail page renders the not-found API result client-side.
  const notFound = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname ===
      `/api/students/${students.lakeside.id}`,
  )
  await page.goto(`/students/${students.lakeside.id}`)
  expect((await notFound).status()).toBe(404)
  await expect(
    page.getByRole('heading', { name: 'Student unavailable' }),
  ).toBeVisible()
})

test('a mentor records and saves a review that survives a reload', async ({
  page,
  signInAs,
}) => {
  await signInAs('mentor')
  await page.goto(`/students/${students.review.id}?lesson=week-1`)
  const present = page
    .getByRole('group', {
      name: 'The starter project opens in a live preview.',
    })
    .getByRole('radio', { name: 'Present', exact: true })
  const confident = page
    .getByRole('group', { name: 'Understanding' })
    .getByRole('radio', { name: 'Confident', exact: true })
  // These styled radios hide the native inputs visually but support keyboard input.
  await present.press('Space')
  await confident.press('Space')
  const nextStep = page.getByRole('textbox', { name: 'Next step (optional)' })
  await nextStep.focus()
  await page.keyboard.type('  Add alt text\nto the gallery images.  ')
  await expect(page.getByText('39 of 280 characters')).toBeVisible()
  await page.getByRole('button', { name: 'Save review' }).click()
  await expect(
    page.getByRole('status').filter({ hasText: 'Review saved.' }),
  ).toBeVisible()
  await expect(nextStep).toHaveValue('Add alt text to the gallery images.')

  await page.reload()
  await expect(present).toBeChecked()
  await expect(confident).toBeChecked()
  await expect(nextStep).toHaveValue('Add alt text to the gallery images.')
})

test('a mentor uploads a PDF deck and opens it on the stage', async ({
  page,
  signInAs,
}) => {
  await signInAs('mentor')
  await page.goto('/present?lesson=week-2')
  await page.getByRole('button', { name: 'Add PDF deck' }).click()
  const dialog = page.getByRole('dialog', { name: /Add a slide deck/ })
  await dialog.getByLabel('PDF file').setInputFiles({
    name: 'Product card demo.pdf',
    mimeType: 'application/pdf',
    buffer: demoPdf,
  })
  await dialog.getByRole('button', { name: 'Upload deck' }).click()
  await expect(
    page.getByRole('radio', { name: /Product card demo/ }),
  ).toBeChecked()

  const [stage] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Present (opens in new tab)' }).click(),
  ])
  await expect(
    stage.getByRole('heading', { name: 'Product card demo' }),
  ).toBeVisible()
  await expect(stage.getByRole('button', { name: 'Next slide' })).toBeDisabled()
  await expect(
    stage.getByRole('alert').filter({ hasText: /could not be shown/ }),
  ).toHaveCount(0)
})

test('a user removed from their last school sees the no-access state on next navigation', async ({
  page,
  signInAs,
}) => {
  await signInAs('otherSchool')
  await page.goto('/students')
  await expect(page.getByRole('row', { name: /Robin Brook/ })).toBeVisible()

  const client = new Client({ connectionString: process.env.DATABASE_URL })
  await client.connect()
  try {
    const removed = await client.query(
      'DELETE FROM school_memberships WHERE user_id = $1 RETURNING school_id, role, added_by_id',
      [accounts.otherSchool.login],
    )
    const membership = removed.rows[0]
    expect(removed.rowCount).toBe(1)
    try {
      // A new request checks authorization with the same, still-valid session cookie.
      await page.goto('/curriculum')
      await expect(
        page.getByRole('heading', {
          name: "You don't have access to tech2elevate",
        }),
      ).toBeVisible()
    } finally {
      await client.query(
        'INSERT INTO school_memberships (user_id, school_id, role, added_by_id) VALUES ($1, $2, $3, $4)',
        [
          accounts.otherSchool.login,
          membership.school_id,
          membership.role,
          membership.added_by_id,
        ],
      )
    }
  } finally {
    await client.end()
  }
})

test('People is the only current sidebar link when an owner opens a school', async ({
  page,
  signInAs,
}) => {
  await signInAs('owner')
  await page.goto('/schools')
  await page.getByRole('link', { name: 'Maple Grove', exact: true }).click()
  await expect(
    page.getByRole('rowheader', { name: /Morgan Admin/ }),
  ).toBeVisible()
  await expect(
    page
      .getByRole('navigation', { name: 'Breadcrumb' })
      .getByText('People', { exact: true }),
  ).toBeVisible()
  const nav = page.getByRole('navigation', { name: 'Primary Navigation' })
  await expect(nav.getByRole('link', { name: 'People' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(nav.getByRole('link', { name: 'Schools' })).not.toHaveAttribute(
    'aria-current',
    'page',
  )
})

test('a mentor cannot open People or Schools', async ({ page, signInAs }) => {
  await signInAs('mentor')
  const main = page.getByRole('main')
  const messages = new Set<string>()
  for (const path of [
    '/schools/maple-grove/people',
    '/schools/lakeside/people',
    '/schools/no-such-school/people',
    '/schools',
  ]) {
    await page.goto(path)
    await expect(
      main.getByRole('heading', {
        level: 1,
        name: "You don't have permission to view this page",
      }),
    ).toBeVisible()
    await expect(
      main.getByText(
        'If you need access, ask a school admin or a program owner.',
      ),
    ).toBeVisible()
    messages.add(await main.innerText())
  }
  expect(messages.size).toBe(1)

  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 800 })
      await expect(
        main.getByRole('link', { name: 'Return to this week' }),
      ).toBeInViewport()
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width)
    }
  }

  await main.getByRole('link', { name: 'Return to this week' }).click()
  await expect(
    page.getByRole('heading', { level: 1, name: 'Overview' }),
  ).toBeVisible()
})

test('an admin changes the active week in Class settings and the Overview banner follows; browsing another lesson does not', async ({
  page,
  signInAs,
}) => {
  await signInAs('admin')
  const client = new Client({ connectionString: process.env.DATABASE_URL })
  await client.connect()
  try {
    const original = await client.query(
      'SELECT current_lesson_id FROM schools WHERE id = $1',
      ['maple-grove'],
    )
    const originalLesson = original.rows[0].current_lesson_id as string
    const changedLesson = originalLesson === 'week-2' ? 'week-1' : 'week-2'
    const changedWeek = changedLesson === 'week-2' ? 2 : 1
    const previewLesson = 'week-3'

    try {
      await page.goto('/present')
      await page.getByRole('button', { name: 'Class settings' }).click()
      const dialog = page.getByRole('dialog', {
        name: 'Class settings · Maple Grove',
      })
      await expect(
        dialog.getByLabel('Active week for Maple Grove'),
      ).toHaveValue(originalLesson)
      await dialog
        .getByLabel('Active week for Maple Grove')
        .selectOption(changedLesson)
      await dialog
        .getByRole('button', { name: 'Change active week for Maple Grove' })
        .click()
      await expect(dialog).toBeHidden()

      await page.goto('/')
      const banner = page
        .getByRole('region')
        .filter({ hasText: 'Currently teaching' })
      await expect(banner).toContainText(`Week ${changedWeek} of`)

      await page.goto('/present')
      await page.getByLabel('Choose lesson').selectOption(previewLesson)
      await expect(page.getByText('Lesson preview')).toBeVisible()
      await expect(
        page.getByText(
          `This is not Maple Grove's current week (Week ${changedWeek}).`,
        ),
      ).toBeVisible()
      await page.goto('/')
      await expect(banner).toContainText(`Week ${changedWeek} of`)
    } finally {
      await client.query(
        'UPDATE schools SET current_lesson_id = $1 WHERE id = $2',
        [originalLesson, 'maple-grove'],
      )
    }
  } finally {
    await client.end()
  }
})

test('an admin cannot remove the last admin from People', async ({
  page,
  signInAs,
}) => {
  await signInAs('admin')
  const client = new Client({ connectionString: process.env.DATABASE_URL })
  await client.connect()
  try {
    const admins = await client.query(
      "SELECT user_id, school_id, role, added_by_id FROM school_memberships WHERE school_id = $1 AND role = 'admin'",
      ['maple-grove'],
    )
    expect(admins.rows.map((row) => row.user_id)).toEqual([
      accounts.admin.login,
    ])
    const membership = admins.rows[0]
    try {
      await page.goto('/schools/maple-grove/people')
      const row = page
        .getByRole('table', { name: 'People at Maple Grove' })
        .getByRole('row', { name: /Morgan Admin/ })
      await expect(row.getByText('Admin', { exact: true })).toBeVisible()
      await row.getByRole('button', { name: 'Remove' }).click()
      const dialog = page.getByRole('dialog', {
        name: 'Remove Morgan Admin from Maple Grove?',
      })
      const response = page.waitForResponse(
        (response) =>
          response.request().method() === 'DELETE' &&
          new URL(response.url()).pathname ===
            '/api/schools/maple-grove/members/e2e-admin',
      )
      await dialog.getByRole('button', { name: 'Remove', exact: true }).click()
      expect((await response).status()).toBe(409)
      await expect(
        dialog.getByText('A school needs at least one admin'),
      ).toBeVisible()
      await page.reload()
      await expect(row.getByText('Admin', { exact: true })).toBeVisible()
    } finally {
      await client.query(
        'INSERT INTO school_memberships (user_id, school_id, role, added_by_id) VALUES ($1, $2, $3, $4) ON CONFLICT (user_id, school_id) DO NOTHING',
        [
          membership.user_id,
          membership.school_id,
          membership.role,
          membership.added_by_id,
        ],
      )
    }
  } finally {
    await client.end()
  }
})
