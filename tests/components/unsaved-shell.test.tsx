import { fireEvent, render, screen } from '@testing-library/react'
import {
  UnsavedChangesProvider,
  useConfirmLeave,
} from '@/components/UnsavedChanges'
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }))
it('confirms unsaved changes in a dialog outside the workspace shell', async () => {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.setAttribute('open', '')
    },
  })
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.removeAttribute('open')
    },
  })
  function Leave() {
    const confirm = useConfirmLeave(true)
    return <button onClick={() => void confirm()}>Leave</button>
  }
  render(
    <UnsavedChangesProvider>
      <Leave />
    </UnsavedChangesProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Leave' }))
  expect(
    await screen.findByRole('dialog', { name: 'Discard unsaved changes?' }),
  ).toBeVisible()
})
