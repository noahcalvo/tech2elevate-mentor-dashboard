/** @jest-environment node */
import { readFileSync } from 'node:fs'

const css = () => readFileSync('src/styles/tokens.css', 'utf8')
const properties = (block: string) =>
  Object.fromEntries(
    [...block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(([, key, value]) => [
      key,
      value.trim(),
    ]),
  )
const schemes = () => {
  const text = css()
  const light = text.match(/:root\s*\{([^}]*)\}/)?.[1] ?? ''
  const dark =
    text.match(
      /@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{([^}]*)\}/,
    )?.[1] ?? ''
  return [properties(light), properties(dark)]
}
const luminance = (color: string) => {
  expect(color).toMatch(/^#[\da-f]{6}$/i)
  const channels = [1, 3, 5]
    .map((i) => parseInt(color.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
}
const contrast = (a: string, b: string) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (high + 0.05) / (low + 0.05)
}

it('defines the same custom properties in light and dark', () => {
  const [light, dark] = schemes()
  expect(Object.keys(light).length).toBeGreaterThan(10)
  expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort())
})

it('meets 4.5:1 contrast for text, secondary text, on-action and error against their backgrounds in both schemes', () => {
  for (const scheme of schemes()) {
    for (const [foreground, background] of [
      ['--color-text', '--color-page'],
      ['--color-text', '--color-panel'],
      ['--color-text-secondary', '--color-page'],
      ['--color-text-secondary', '--color-panel'],
      ['--color-on-action', '--color-action'],
      ['--color-error', '--color-panel'],
      ['--color-error', '--color-page'],
    ])
      expect(
        contrast(scheme[foreground], scheme[background]),
      ).toBeGreaterThanOrEqual(4.5)
  }
})
