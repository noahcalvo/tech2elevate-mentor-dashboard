import { ForbiddenError, UnauthorizedError } from '@/server/authErrors'

import type { ClientViewer } from '@/components/ViewerProvider'
import type { SchoolRole, Viewer } from '@/server/auth'

export function testViewer({
  schools = { 'school-maple': 'mentor' },
  ...overrides
}: Partial<Viewer> & { schools?: Record<string, SchoolRole> } = {}): Viewer {
  return {
    actor: { id: 'real-user', name: 'Real Mentor' },
    githubId: 22,
    login: 'test-mentor',
    programOwner: false,
    memberships: new Map(Object.entries(schools)),
    ...overrides,
  }
}

export function viewerMock() {
  return {
    ForbiddenError,
    UnauthorizedError,
    getViewer: jest.fn(),
    requireViewer: jest.fn(),
  }
}

export function testClientViewer(name = 'Jordan Rivera'): ClientViewer {
  return {
    name,
    login: 'test-mentor',
    programOwner: false,
    memberships: [{ schoolId: 'school-maple', role: 'mentor' }],
  }
}

export function mockViewer(viewer: Viewer | null): void {
  const { getViewer, requireViewer } =
    jest.requireMock<ReturnType<typeof viewerMock>>('@/server/auth')
  getViewer.mockResolvedValue(viewer)
  if (viewer) {
    requireViewer.mockResolvedValue(viewer)
  } else {
    requireViewer.mockRejectedValue(
      new UnauthorizedError('Authentication required'),
    )
  }
}
