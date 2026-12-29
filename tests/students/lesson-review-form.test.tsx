import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'

import { LessonReviewForm } from '../../src/features/students/review/LessonReviewForm'
import type { Lesson } from '../../src/features/curriculum/lessons'
import type { Detail, Review } from '../../src/features/students/review/types'

const lesson: Lesson = {
  id: 'lesson-1',
  title: 'Product card',
  description: 'Build a product card.',
  sourceUrl: 'https://tech2elevate.com/curriculum',
  understandingPrompt: 'Why use a grid?',
  deliverables: [
    { id: 'name', description: 'Product name', required: true },
    { id: 'image', description: 'Product image', required: true },
    { id: 'extra', description: 'Optional styling', required: false },
  ],
}
const initial = {
  deliverables: {
    name: 'present' as const,
    image: 'not_yet_checked' as const,
    extra: 'not_yet_checked' as const,
  },
  understanding: 'not_yet_assessed' as const,
}
const emptyDetail: Detail = {
  student: {
    id: 'avery',
    name: 'Avery Chen',
    mentorName: 'Jordan Rivera',
    schoolId: 'school-maple',
  },
  reviews: [],
  audit: [],
}
const response = (status = 200) =>
  ({ ok: status === 200, status, json: async () => ({}) }) as Response
const choice = (group: string, option: string) =>
  within(screen.getByRole('group', { name: group })).getByRole('radio', {
    name: option,
  })
const expectNotYetAssessed = () => {
  for (const radio of within(
    screen.getByRole('group', { name: 'Understanding' }),
  ).getAllByRole('radio'))
    expect(radio).not.toBeChecked()
  expect(screen.getByText('Not yet assessed')).toBeInTheDocument()
}
const nextStepField = () =>
  screen.getByRole('textbox', { name: 'Next step (optional)' })
const sentBody = (fetcher: jest.SpyInstance, call = 0) =>
  JSON.parse(String(fetcher.mock.calls[call][1]?.body))
const show = (
  props: Partial<React.ComponentProps<typeof LessonReviewForm>> = {},
) =>
  render(
    <LessonReviewForm
      studentId="avery"
      lesson={lesson}
      refresh={async () => emptyDetail}
      onDirtyChange={() => {}}
      {...props}
    />,
  )

afterEach(() => jest.restoreAllMocks())

it('records work and understanding independently', () => {
  show({ initial })
  expect(screen.getByText('1 of 3 present')).toBeInTheDocument()
  fireEvent.click(choice('Product image', 'Present'))
  expect(screen.getByText('2 of 3 present')).toBeInTheDocument()
  expectNotYetAssessed()
  fireEvent.click(choice('Understanding', 'Developing'))
  expect(choice('Product image', 'Present')).toBeChecked()
})

it('explains the selected understanding level', () => {
  show()
  fireEvent.click(choice('Understanding', 'Developing'))
  expect(
    screen.getByText('Developing: Explains parts with prompts.'),
  ).toHaveAttribute('aria-live', 'polite')
})

it('offers exactly three understanding options with identical styling classes', () => {
  show()
  const radios = within(
    screen.getByRole('group', { name: 'Understanding' }),
  ).getAllByRole<HTMLInputElement>('radio')
  expect(radios.map((radio) => radio.labels?.[0].textContent)).toEqual([
    'Needs support',
    'Developing',
    'Confident',
  ])
  const classes = radios.map((radio) => radio.labels?.[0].className)
  expect(classes[0]).toBeTruthy()
  expect(classes).toEqual(Array(3).fill(classes[0]))
})

it('clears a mistaken understanding choice and saves it as not yet assessed', async () => {
  const saved = { ...initial, understanding: 'confident' as const }
  const fetcher = jest.spyOn(global, 'fetch').mockResolvedValue(response())
  show({ initial: saved })
  expect(choice('Understanding', 'Confident')).toBeChecked()
  // A native button, so Enter and Space activate it as well as a click.
  const clear = screen.getByRole('button', { name: 'Clear choice' })
  clear.focus()
  fireEvent.click(clear)
  expectNotYetAssessed()
  expect(clear).not.toBeInTheDocument()
  expect(choice('Understanding', 'Needs support')).toHaveFocus()
  fireEvent.click(screen.getByRole('button', { name: 'Save review' }))
  await screen.findByText('Review saved.')
  expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toEqual({
    ...initial,
    understanding: 'not_yet_assessed',
    nextStep: null,
    expected: { ...saved, nextStep: null },
  })
})

it('offers to clear understanding only, and only once a choice is made', () => {
  show({ initial })
  expect(
    screen.queryByRole('button', { name: 'Clear choice' }),
  ).not.toBeInTheDocument()
  fireEvent.click(choice('Understanding', 'Developing'))
  expect(
    within(screen.getByRole('group', { name: 'Understanding' })).getByRole(
      'button',
      { name: 'Clear choice' },
    ),
  ).toBeInTheDocument()
})

it('keeps the save bar visible and announces save results', async () => {
  let finish: (value: Response) => void = () => {}
  const pending = new Promise<Response>((resolve) => {
    finish = resolve
  })
  const fetcher = jest.spyOn(global, 'fetch').mockReturnValue(pending)
  show({ initial })
  const saveBar = within(screen.getByRole('region', { name: 'Review actions' }))
  expect(saveBar.getByRole('status')).toHaveTextContent('No changes')
  expect(screen.getByRole('button', { name: 'Save review' })).toBeDisabled()
  fireEvent.click(choice('Understanding', 'Developing'))
  expect(saveBar.getByRole('status')).toHaveTextContent('Unsaved changes')
  expect(screen.getByRole('button', { name: 'Discard changes' })).toBeEnabled()
  fireEvent.click(screen.getByRole('button', { name: 'Save review' }))
  expect(saveBar.getByRole('status')).toHaveTextContent('Saving…')
  expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toEqual({
    deliverables: initial.deliverables,
    understanding: 'developing',
    nextStep: null,
    expected: { ...initial, nextStep: null },
  })
  await act(async () => {
    finish(response())
    await pending
  })
  expect(saveBar.getByRole('status')).toHaveTextContent('Review saved.')
  expect(saveBar.getByRole('button', { name: 'Save review' })).toBeVisible()
})

it('keeps the draft and offers retry when saving fails', async () => {
  jest.spyOn(global, 'fetch').mockResolvedValue(response(500))
  show()
  fireEvent.click(choice('Understanding', 'Developing'))
  fireEvent.click(screen.getByRole('button', { name: 'Save review' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'The review could not be saved. Please try again.',
  )
  expect(choice('Understanding', 'Developing')).toBeChecked()
  expect(screen.getByRole('button', { name: 'Save review' })).toBeEnabled()
})

it('offers to load the latest review after a conflict', async () => {
  jest.spyOn(global, 'fetch').mockResolvedValue(response(409))
  show()
  fireEvent.click(choice('Understanding', 'Developing'))
  fireEvent.click(screen.getByRole('button', { name: 'Save review' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'This review was changed by another mentor. Your draft has not been saved.',
  )
  expect(
    screen.getByRole('button', { name: 'Discard draft and load latest' }),
  ).toBeEnabled()
  expect(
    screen.queryByRole('button', { name: 'Discard changes' }),
  ).not.toBeInTheDocument()
  fireEvent.click(choice('Understanding', 'Confident'))
  expect(screen.getByRole('button', { name: 'Save review' })).toBeDisabled()
  expect(
    screen.getByRole('button', { name: 'Discard draft and load latest' }),
  ).toBeEnabled()
})

it('loads the latest review and uses it as the next save baseline without a prop update', async () => {
  const latest: Omit<Review, 'lessonId'> = {
    deliverables: {
      name: 'not_yet_complete',
      image: 'present',
      extra: 'not_yet_checked',
    },
    understanding: 'confident',
    nextStep: 'Add a footer.',
  }
  const detail: Detail = {
    student: emptyDetail.student,
    reviews: [{ lessonId: 'lesson-1', ...latest }],
    audit: [],
  }
  const fetcher = jest
    .spyOn(global, 'fetch')
    .mockResolvedValueOnce(response(409))
    .mockResolvedValueOnce(response())
  show({ initial, refresh: async () => detail })
  fireEvent.click(choice('Understanding', 'Developing'))
  fireEvent.click(screen.getByRole('button', { name: 'Save review' }))
  await screen.findByRole('alert')
  fireEvent.click(
    screen.getByRole('button', { name: 'Discard draft and load latest' }),
  )
  await waitFor(() =>
    expect(choice('Understanding', 'Confident')).toBeChecked(),
  )
  expect(choice('Product name', 'Not yet complete')).toBeChecked()
  expect(choice('Product image', 'Present')).toBeChecked()
  expect(nextStepField()).toHaveValue('Add a footer.')
  expect(screen.getByText('No changes')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Save review' })).toBeDisabled()
  fireEvent.click(choice('Understanding', 'Needs support'))
  fireEvent.click(screen.getByRole('button', { name: 'Save review' }))
  await screen.findByText('Review saved.')
  expect(JSON.parse(String(fetcher.mock.calls[1][1]?.body))).toEqual({
    deliverables: latest.deliverables,
    understanding: 'needs_support',
    nextStep: 'Add a footer.',
    expected: latest,
  })
})

it('discards a draft back to the saved review', () => {
  show({ initial })
  fireEvent.click(choice('Product name', 'Not yet complete'))
  fireEvent.click(choice('Understanding', 'Developing'))
  fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }))
  expect(choice('Product name', 'Present')).toBeChecked()
  expectNotYetAssessed()
  expect(screen.getByText('No changes')).toBeInTheDocument()
})

it('offers the next student only after a successful save', async () => {
  jest.spyOn(global, 'fetch').mockResolvedValue(response())
  show({
    nextStudent: {
      name: 'Elijah Brooks',
      href: '/students/elijah?lesson=lesson-1',
    },
  })
  expect(
    screen.queryByRole('link', { name: /Next student/ }),
  ).not.toBeInTheDocument()
  fireEvent.click(choice('Understanding', 'Developing'))
  fireEvent.click(screen.getByRole('button', { name: 'Save review' }))
  expect(
    await screen.findByRole('link', { name: 'Next student: Elijah Brooks' }),
  ).toHaveAttribute('href', '/students/elijah?lesson=lesson-1')
})

it('defaults missing reviews to unchecked and not assessed', () => {
  show()
  expect(choice('Product name', 'Not yet checked')).toBeChecked()
  expect(choice('Optional styling (optional)', 'Not yet checked')).toBeChecked()
  expectNotYetAssessed()
})

it('does not mark a lesson without required deliverables complete', () => {
  show({ lesson: { ...lesson, deliverables: [] } })
  expect(screen.getByText('0 of 0 present')).toBeInTheDocument()
  expect(screen.queryByText('Complete')).not.toBeInTheDocument()
})

it('shows the suggested question before understanding choices', () => {
  show()
  expect(
    screen
      .getByText('Why use a grid?')
      .compareDocumentPosition(choice('Understanding', 'Needs support')) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
})

describe('next step', () => {
  const saved = { ...initial, nextStep: 'Add a footer.' }

  it('offers an optional next step with a hint and a character count', () => {
    show({ initial: saved })
    const field = nextStepField()
    expect(
      screen.getByRole('heading', { name: '3. Next step' }),
    ).toBeInTheDocument()
    expect(field.tagName).toBe('TEXTAREA')
    expect(field).toHaveValue('Add a footer.')
    expect(field).toHaveAttribute('maxLength', '280')
    expect(field).toHaveAccessibleDescription(
      'Describe the work to do next, not the person. For example: Add alt text to the gallery images. 13 of 280 characters',
    )
    fireEvent.change(field, { target: { value: 'Add a nav bar' } })
    expect(screen.getByText('13 of 280 characters')).toBeInTheDocument()
    fireEvent.change(field, { target: { value: 'Add a nav bar.' } })
    expect(screen.getByText('14 of 280 characters')).toBeInTheDocument()
  })

  it('starts empty when no next step is saved', () => {
    show({ initial })
    expect(nextStepField()).toHaveValue('')
    expect(screen.getByText('0 of 280 characters')).toBeInTheDocument()
  })

  it('announces the count only when 20 or fewer characters remain', () => {
    show()
    const live = screen.getByTestId('next-step-limit')
    expect(live).toHaveAttribute('aria-live', 'polite')
    fireEvent.change(nextStepField(), { target: { value: 'a'.repeat(259) } })
    expect(live).toBeEmptyDOMElement()
    fireEvent.change(nextStepField(), { target: { value: 'a'.repeat(260) } })
    expect(live).toHaveTextContent('20 characters or fewer left.')
    fireEvent.change(nextStepField(), { target: { value: 'a'.repeat(279) } })
    expect(live).toHaveTextContent('20 characters or fewer left.')
    fireEvent.change(nextStepField(), { target: { value: 'a'.repeat(280) } })
    expect(live).toHaveTextContent('No characters left.')
  })

  it('saves a one-line next step with its baseline and uses it for the next save', async () => {
    const fetcher = jest.spyOn(global, 'fetch').mockResolvedValue(response())
    const onDirtyChange = jest.fn()
    show({ initial: saved, onDirtyChange })
    fireEvent.change(nextStepField(), {
      target: { value: '  Add a header\n with a logo.  ' },
    })
    expect(onDirtyChange).toHaveBeenLastCalledWith(true)
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save review' }))
    await screen.findByText('Review saved.')
    expect(sentBody(fetcher)).toEqual({
      ...initial,
      nextStep: 'Add a header with a logo.',
      expected: saved,
    })
    expect(nextStepField()).toHaveValue('Add a header with a logo.')
    fireEvent.change(nextStepField(), { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save review' }))
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2))
    expect(sentBody(fetcher, 1)).toEqual({
      ...initial,
      nextStep: null,
      expected: { ...initial, nextStep: 'Add a header with a logo.' },
    })
  })

  it('discards an edited next step back to the saved one', () => {
    show({ initial: saved })
    fireEvent.change(nextStepField(), { target: { value: 'Something else' } })
    fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }))
    expect(nextStepField()).toHaveValue('Add a footer.')
    expect(screen.getByText('No changes')).toBeInTheDocument()
  })

  it('keeps the typed next step after a conflict until the latest is loaded', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(response(409))
    const latest = { ...saved, nextStep: 'Add a header.' }
    show({
      initial: saved,
      refresh: async () => ({
        ...emptyDetail,
        reviews: [{ lessonId: 'lesson-1', ...latest }],
      }),
    })
    fireEvent.change(nextStepField(), { target: { value: 'Add a nav bar.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save review' }))
    await screen.findByRole('alert')
    expect(nextStepField()).toHaveValue('Add a nav bar.')
    fireEvent.click(
      screen.getByRole('button', { name: 'Discard draft and load latest' }),
    )
    await waitFor(() => expect(nextStepField()).toHaveValue('Add a header.'))
  })

  it('can be reached by keyboard after the understanding choices', () => {
    show()
    expect(
      choice('Understanding', 'Confident').compareDocumentPosition(
        nextStepField(),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(nextStepField()).not.toHaveAttribute('tabindex')
  })
})
