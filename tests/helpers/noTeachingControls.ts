import { screen } from '@testing-library/react'

export function expectNoTeachingControls() {
  for (const role of ['button', 'link', 'menuitem']) {
    for (const name of [
      'Class settings',
      /^Change active week\b/i,
      'Add PDF deck',
      'Remove deck',
      /^More actions for\b/i,
    ]) {
      expect(screen.queryByRole(role, { name })).not.toBeInTheDocument()
    }
  }
}
