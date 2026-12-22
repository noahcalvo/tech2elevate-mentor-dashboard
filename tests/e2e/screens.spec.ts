import { expect, test } from './fixtures'
import { screenshotDeck, screenshotInviteToken, students } from './seed-data'

import type { Locator } from '@playwright/test'

test.describe.configure({ timeout: 60_000 })

async function expectReadableSurface(text: Locator, colorScheme: string) {
  await expect(async () => {
    const { foreground, background } = await text.evaluate((element) => {
      function luminance(color: string) {
        const channels = color
          .match(/\d+/g)!
          .slice(0, 3)
          .map((channel) => {
            const value = Number(channel) / 255
            return value <= 0.04045
              ? value / 12.92
              : ((value + 0.055) / 1.055) ** 2.4
          })
        return (
          0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
        )
      }
      const foreground = luminance(getComputedStyle(element).color)
      let surface: Element | null = element
      while (surface) {
        const color = getComputedStyle(surface).backgroundColor
        if (color.startsWith('rgb(')) {
          return { foreground, background: luminance(color) }
        }
        surface = surface.parentElement
      }
      return { foreground, background: 1 }
    })
    expect(background < 0.5).toBe(colorScheme === 'dark')
    expect(
      (Math.max(foreground, background) + 0.05) /
        (Math.min(foreground, background) + 0.05),
    ).toBeGreaterThanOrEqual(4.5)
  }).toPass({ timeout: 5000 })
}

const routes = [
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

const viewports = [
  { width: 1440, height: 1000 },
  { width: 390, height: 844 },
  { width: 320, height: 640 },
]

for (const viewport of viewports) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`${viewport.width}px ${colorScheme}`, () => {
      test.use({ viewport, colorScheme })

      for (const route of routes) {
        test(`captures ${route.slug}`, async ({ page, signInAs }) => {
          if (route.slug !== 'invite')
            await signInAs(
              route.slug === 'students-progress'
                ? 'otherSchool'
                : route.slug === 'people' || route.slug === 'activate-week'
                  ? 'admin'
                  : route.slug === 'schools'
                    ? 'owner'
                    : 'mentor',
            )
          await page.goto(route.path)
          await expect(
            page.getByRole('heading', { level: 1, name: route.heading }),
          ).toBeVisible()
          if (route.slug.startsWith('student')) {
            expect(
              await page.evaluate(() => document.documentElement.scrollWidth),
            ).toBe(viewport.width)
          }

          if (route.slug === 'home' || route.slug === 'students') {
            await expect(
              page.getByRole('link', { name: /Review Avery Meadow/ }),
            ).toBeVisible()
          } else if (route.slug === 'present') {
            await expect(
              page.getByRole('radio', { name: /Kickoff demo/ }),
            ).toBeChecked()
          }

          if (
            ['present', 'upload-deck', 'activate-week'].includes(route.slug)
          ) {
            await expect(
              page.getByLabel(`First slide of ${screenshotDeck.name}`),
            ).toHaveAttribute('data-rendered', 'true')
          }

          if (route.slug === 'home') {
            await expectReadableSurface(
              page.getByText('Currently teaching', { exact: true }),
              colorScheme,
            )
            await expectReadableSurface(
              page.getByRole('link', { name: 'Full lesson guide' }),
              colorScheme,
            )
          } else if (route.slug === 'curriculum') {
            await expectReadableSurface(
              page.getByText('Currently teaching', { exact: true }),
              colorScheme,
            )
            await expectReadableSurface(
              page.getByText('Upcoming', { exact: true }).first(),
              colorScheme,
            )
          } else if (route.slug === 'curriculum-week-1') {
            await expect(
              page.getByRole('navigation', { name: 'Breadcrumb', exact: true }),
            ).toHaveCount(1)
            await expect(
              page.getByRole('navigation', {
                name: 'Lesson breadcrumb',
                exact: true,
              }),
            ).toHaveCount(1)
            await expectReadableSurface(
              page.getByRole('heading', { name: 'What students should build' }),
              colorScheme,
            )
          } else if (route.slug === 'students') {
            await expectReadableSurface(
              page.getByRole('rowheader', { name: 'Avery Meadow' }),
              colorScheme,
            )
            await expectReadableSurface(
              page.getByText('Not yet assessed', { exact: true }).first(),
              colorScheme,
            )
          } else if (route.slug === 'students-progress') {
            const matrix = page.getByRole('region', {
              name: 'Progress by week',
            })
            const name = matrix.getByRole('rowheader', {
              name: students.lakeside.name,
            })
            const week = matrix.getByRole('columnheader', { name: 'Week 1' })
            await expect(name).toHaveCSS('position', 'sticky')
            await expect(name).toHaveCSS('left', '0px')
            await expect(week).toHaveCSS('position', 'sticky')
            await expect(week).toHaveCSS('top', '0px')
            await expectReadableSurface(name, colorScheme)
            if (viewport.width < 400) {
              const { before, after, offset } = await matrix.evaluate(
                (scrollport) => {
                  const nameCell = scrollport.querySelector('tbody th')!
                  const before = nameCell.getBoundingClientRect().left
                  scrollport.scrollLeft = scrollport.scrollWidth
                  const after = nameCell.getBoundingClientRect().left
                  const offset = scrollport.scrollLeft
                  scrollport.scrollLeft = 0
                  return { before, after, offset }
                },
              )
              expect(offset).toBeGreaterThan(0)
              expect(after).toBeCloseTo(before)
            }
          } else if (route.slug === 'student') {
            await expect(
              page.getByRole('navigation', { name: 'Breadcrumb', exact: true }),
            ).toHaveCount(1)
            await expect(
              page.getByRole('navigation', {
                name: 'Student breadcrumb',
                exact: true,
              }),
            ).toHaveCount(1)
            await expectReadableSurface(
              page.getByRole('heading', {
                name: '2. What do they understand?',
              }),
              colorScheme,
            )
            await expectReadableSurface(
              page
                .getByRole('group', { name: / review$/ })
                .getByText('Not yet assessed', { exact: true }),
              colorScheme,
            )
            const saveBar = page.getByRole('region', { name: 'Review actions' })
            await expect(saveBar).toHaveCSS('position', 'sticky')
            await page
              .getByRole('heading', { name: '1. What did they build?' })
              .evaluate((heading) =>
                heading.scrollIntoView({ block: 'center' }),
              )
            await expect(saveBar).toBeInViewport()
            await expectReadableSurface(
              saveBar.getByRole('status'),
              colorScheme,
            )
            await page.evaluate(() => window.scrollTo(0, 0))
          } else if (route.slug === 'present') {
            await expectReadableSurface(
              page.getByText(
                'Slide decks are shared across schools for this lesson.',
              ),
              colorScheme,
            )
          } else if (route.slug === 'stage') {
            await expect(
              page.getByTestId('presenter-stage').locator('canvas'),
            ).toHaveAttribute('data-rendered', 'true')
            await expectReadableSurface(
              page.getByRole('link', { name: 'Exit' }),
              'dark',
            )
          } else if (route.slug === 'upload-deck') {
            await page.getByRole('button', { name: 'Add PDF deck' }).click()
            const dialog = page.getByRole('dialog', {
              name: 'Add a slide deck',
            })
            await expect(dialog).toBeVisible()
            await expect(async () => {
              const dropZone = await dialog
                .getByRole('group', { name: 'PDF drop zone' })
                .boundingBox()
              const fileInput = await dialog
                .getByLabel('PDF file')
                .boundingBox()
              if (!dropZone || !fileInput)
                throw new Error('PDF controls not visible')
              expect(fileInput.x).toBeGreaterThan(dropZone.x)
              expect(fileInput.x + fileInput.width).toBeLessThan(
                dropZone.x + dropZone.width,
              )
            }).toPass({ timeout: 5000 })
            await expectReadableSurface(
              dialog.getByText('Week', { exact: true }),
              colorScheme,
            )
            await page.evaluate(() => window.scrollTo(0, 0))
          } else if (route.slug === 'activate-week') {
            await page.getByRole('button', { name: 'Class settings' }).click()
            const dialog = page.getByRole('dialog', { name: /Class settings/ })
            await expect(dialog).toBeVisible()
            await dialog
              .getByLabel('Active week for Maple Grove')
              .selectOption('week-2')
            const confirm = dialog.getByRole('button', {
              name: 'Change active week for Maple Grove',
            })
            await expect(async () => {
              const { width, available } = await confirm.evaluate((button) => {
                const parent = button.closest('dialog')!
                const style = getComputedStyle(parent)
                return {
                  width: button.getBoundingClientRect().width,
                  available:
                    parent.getBoundingClientRect().width -
                    parseFloat(style.paddingLeft) -
                    parseFloat(style.paddingRight) -
                    parseFloat(style.borderLeftWidth) -
                    parseFloat(style.borderRightWidth),
                }
              })
              expect(width).toBeGreaterThan(0)
              expect(width).toBeLessThanOrEqual(available)
            }).toPass({ timeout: 5000 })
            await expectReadableSurface(
              dialog.getByText('New: Week 2'),
              colorScheme,
            )
          } else if (route.slug === 'people' || route.slug === 'schools') {
            await expectReadableSurface(
              page.getByRole('rowheader', {
                name: route.slug === 'people' ? /Morgan Admin/ : 'Maple Grove',
              }),
              colorScheme,
            )
            if (route.slug === 'people') {
              await expectReadableSurface(
                page
                  .getByRole('table', { name: 'Pending invites' })
                  .getByRole('cell', { name: 'Morgan Admin' }),
                colorScheme,
              )
            }
          } else if (route.slug === 'invite') {
            await expectReadableSurface(
              page.getByText("You've been invited as a mentor."),
              colorScheme,
            )
          }

          if (
            [
              'present',
              'stage',
              'upload-deck',
              'activate-week',
              'people',
              'invite',
              'schools',
            ].includes(route.slug)
          ) {
            expect(
              await page.evaluate(() => document.documentElement.scrollWidth),
            ).toBe(viewport.width)
          }

          await page.screenshot({
            fullPage: true,
            animations: 'disabled',
            // Show every control unobscured in the full-page shot. The
            // viewport assertion above checks the actual sticky layout.
            style:
              route.slug === 'student'
                ? '[aria-label="Review actions"] { position: static !important; }'
                : undefined,
            path: `test-results/screens/${route.slug}-${viewport.width}-${colorScheme}.png`,
          })
        })
      }
    })
  }
}
