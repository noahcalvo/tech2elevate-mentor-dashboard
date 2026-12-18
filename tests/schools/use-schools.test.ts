import { act, renderHook } from '@testing-library/react'

import { useSchools } from '@/features/schools/useSchools'

const schools = [
  { id: 'school-maple', name: 'Maple Grove', currentLessonId: 'week-4' },
]

it('does not publish an older load that finishes after reload', async () => {
  let finishInitial!: (response: Response) => void
  const initial = new Promise<Response>((resolve) => {
    finishInitial = resolve
  })
  const latest = { ok: true, json: async () => schools } as Response
  jest
    .spyOn(global, 'fetch')
    .mockReturnValueOnce(initial)
    .mockResolvedValueOnce(latest)

  const { result } = renderHook(useSchools)
  await act(async () => {
    expect(await result.current.reload()).toEqual(schools)
  })
  await act(async () => {
    finishInitial({ ok: true, json: async () => [] } as Response)
    await initial
  })

  expect(result.current.schools).toEqual(schools)
  expect(result.current.error).toBe(false)
})

afterEach(() => jest.restoreAllMocks())
