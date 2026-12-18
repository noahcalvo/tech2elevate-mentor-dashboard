import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom'
import { ConfirmDialog } from '../../src/components/ConfirmDialog'

beforeEach(() => {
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
})

it('focuses Cancel first and reports each choice', async () => {
  const cancel = jest.fn()
  const confirm = jest.fn()
  render(
    <ConfirmDialog
      isOpen
      heading="Discard changes?"
      confirmLabel="Discard"
      onCancel={cancel}
      onConfirm={confirm}
    >
      Unsaved changes
    </ConfirmDialog>,
  )
  const cancelButton = await screen.findByRole('button', { name: 'Cancel' })
  await waitFor(() => expect(cancelButton).toHaveFocus())
  fireEvent.click(cancelButton)
  fireEvent.click(screen.getByRole('button', { name: 'Discard' }))
  expect(cancel).toHaveBeenCalledTimes(1)
  expect(confirm).toHaveBeenCalledTimes(1)
})

it('disables both actions while busy and shows the error', () => {
  render(
    <ConfirmDialog
      isOpen
      heading="Discard changes?"
      confirmLabel="Discard"
      cancelLabel="Keep"
      tone="destructive"
      isBusy
      error="Could not save"
      onCancel={jest.fn()}
      onConfirm={jest.fn()}
    >
      Unsaved changes
    </ConfirmDialog>,
  )
  expect(screen.getByRole('button', { name: 'Keep' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Discard' })).toBeDisabled()
  expect(screen.getByRole('alert')).toHaveTextContent('Could not save')
})
