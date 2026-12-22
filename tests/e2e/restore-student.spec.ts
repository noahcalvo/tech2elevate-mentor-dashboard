import { expect, test } from './fixtures'
import { accounts, students } from './seed-data'
import { mintSessionCookie } from './session'

test('a mentor restores an archived student with the keyboard, and another school cannot', async ({
  page,
  browser,
  baseURL,
  signInAs,
}) => {
  const { id, name, schoolId } = students.maple
  await signInAs('mentor')
  await page.goto(`/students?school=${schoolId}`)
  const row = page.getByRole('row', { name: new RegExp(name) })
  await expect(row).toBeVisible()
  const archived = await page.request.delete(`/api/students/${id}`, {
    headers: { 'content-type': 'application/json' },
  })
  try {
    expect(archived.status()).toBe(200)

    const other = await browser.newContext({ baseURL })
    try {
      await other.addCookies([await mintSessionCookie(accounts.otherSchool)])
      const listed = await other.request.get(
        `/api/students/archived?school=${schoolId}`,
      )
      expect(listed.status()).toBe(404)
      const restored = await other.request.post(`/api/students/${id}/restore`, {
        headers: { 'content-type': 'application/json' },
      })
      expect(restored.status()).toBe(404)
    } finally {
      await other.close()
    }

    await page.setViewportSize({ width: 320, height: 640 })
    await page.reload()
    await expect(page.getByText(/^Showing \d+ of \d+ students$/)).toBeVisible()
    await expect(row).toHaveCount(0)
    await page.getByRole('button', { name: 'Archived students' }).focus()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog', { name: 'Archived students' })
    const restore = dialog.getByRole('button', { name: `Restore ${name}` })
    await expect(restore).toBeVisible()
    expect(
      await dialog.evaluate(
        (element) => element.scrollWidth <= element.clientWidth,
      ),
    ).toBe(true)
    await restore.focus()
    await page.keyboard.press('Enter')
    await expect(
      dialog.getByText(`${name} was restored to the active list.`),
    ).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(
      page.getByRole('button', { name: 'Archived students' }),
    ).toBeFocused()
    await expect(row).toBeVisible()
  } finally {
    // Later specs need this student. 409 means the steps above restored them.
    const cleanup = await page.request.post(`/api/students/${id}/restore`, {
      headers: { 'content-type': 'application/json' },
    })
    expect([200, 409]).toContain(cleanup.status())
  }
})
