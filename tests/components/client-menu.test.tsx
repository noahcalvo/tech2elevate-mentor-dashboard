import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { Menu } from '@/components/ClientMenu'
it('retains the compound menu interface and lets a user choose an action', () => {
  const action = jest.fn()
  function Example() {
    const [open, setOpen] = useState(false)
    return (
      <Menu isOpen={open}>
        <Menu.Toggle onClick={() => setOpen(!open)}>Options</Menu.Toggle>
        <Menu.Item onClick={action}>Edit</Menu.Item>
      </Menu>
    )
  }
  render(<Example />)
  fireEvent.click(screen.getByRole('button', { name: 'Options' }))
  fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }))
  expect(action).toHaveBeenCalledTimes(1)
})

it('opens an uncontrolled menu and closes it with Escape, returning focus', () => {
  const onClose = jest.fn()
  render(
    <Menu onClose={onClose}>
      <Menu.Toggle>Options</Menu.Toggle>
      <Menu.Item>Edit</Menu.Item>
    </Menu>,
  )
  const trigger = screen.getByRole('button', { name: 'Options' })
  fireEvent.click(trigger)
  const item = screen.getByRole('menuitem', { name: 'Edit' })
  expect(item).toHaveFocus()
  fireEvent.keyDown(item, { key: 'Escape' })
  expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  expect(trigger).toHaveFocus()
  expect(onClose).toHaveBeenCalledTimes(1)
})
