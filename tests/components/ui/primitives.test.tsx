import { fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Tabs } from '@/components/ui/Tabs'
import { Dialog } from '@/components/ui/Dialog'
import { Menu } from '@/components/ui/Menu'
import { Field } from '@/components/ui/Field'
import { TextInput } from '@/components/ui/TextInput'
import { Table } from '@/components/ui/Table'
import { InlineAlert } from '@/components/ui/InlineAlert'

it('renders variants as buttons with accessible names', () => {
  render(
    <>
      {(['primary', 'secondary', 'quiet', 'danger'] as const).map((variant) => (
        <Button key={variant} variant={variant}>
          {variant}
        </Button>
      ))}
    </>,
  )
  for (const name of ['primary', 'secondary', 'quiet', 'danger'])
    expect(screen.getByRole('button', { name })).toBeEnabled()
})

it('is disabled and announces busy while loading', () => {
  render(<Button loading>Save</Button>)
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute(
    'aria-busy',
    'true',
  )
})

it('moves selection with arrow keys and exposes aria-selected', () => {
  function Example() {
    const [value, setValue] = useState('one')
    return (
      <Tabs
        label="Views"
        value={value}
        onChange={setValue}
        tabs={[
          { value: 'one', label: 'One', content: 'First' },
          { value: 'two', label: 'Two', content: 'Second' },
        ]}
      />
    )
  }
  render(<Example />)
  const first = screen.getByRole('tab', { name: 'One' })
  first.focus()
  fireEvent.keyDown(first, { key: 'ArrowRight' })
  expect(screen.getByRole('tab', { name: 'Two' })).toHaveFocus()
  expect(screen.getByRole('tab', { name: 'Two' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  expect(screen.getByRole('tabpanel')).toHaveTextContent('Second')
})

it('traps nothing, closes on Escape, returns focus to the opener', () => {
  // JSDOM does not implement the native dialog methods.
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
  function Example() {
    const [open, setOpen] = useState(false)
    return (
      <>
        <button onClick={() => setOpen(true)}>Open</button>
        <Dialog open={open} onClose={() => setOpen(false)} title="Confirm">
          <button>Inside</button>
        </Dialog>
      </>
    )
  }
  render(<Example />)
  const opener = screen.getByRole('button', { name: 'Open' })
  opener.focus()
  fireEvent.click(opener)
  expect(screen.getByRole('dialog', { name: 'Confirm' })).toBeInTheDocument()
  fireEvent(
    screen.getByRole('dialog'),
    new Event('cancel', { cancelable: true }),
  )
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(opener).toHaveFocus()
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close')
})

it('renders nothing on the server when closed', () => {
  expect(
    renderToString(
      <Dialog open={false} onClose={() => {}} title="Confirm">
        Content
      </Dialog>,
    ),
  ).toBe('')
})

it('returns focus to the explicit opener when clicking does not focus it', () => {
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
  function Example() {
    const [open, setOpen] = useState(false)
    const opener = useRef<HTMLButtonElement>(null)
    return (
      <>
        <button ref={opener} onClick={() => setOpen(true)}>
          Open
        </button>
        <Dialog
          open={open}
          onClose={() => setOpen(false)}
          title="Confirm"
          returnFocusRef={opener}
        >
          <button>Inside</button>
        </Dialog>
      </>
    )
  }
  render(<Example />)
  const opener = screen.getByRole('button', { name: 'Open' })
  fireEvent.click(opener)
  fireEvent(
    screen.getByRole('dialog'),
    new Event('cancel', { cancelable: true }),
  )
  expect(opener).toHaveFocus()
})

it('returns focus to a pointer-focused opener without an explicit ref', () => {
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
  function Example() {
    const [open, setOpen] = useState(false)
    return (
      <>
        <button onClick={() => setOpen(true)}>Open</button>
        <Dialog open={open} onClose={() => setOpen(false)} title="Confirm">
          <button>Inside</button>
        </Dialog>
      </>
    )
  }
  render(<Example />)
  const opener = screen.getByRole('button', { name: 'Open' })
  opener.focus() // fireEvent.click does not apply the browser's pointer focus.
  fireEvent.click(opener)
  fireEvent(
    screen.getByRole('dialog'),
    new Event('cancel', { cancelable: true }),
  )
  expect(opener).toHaveFocus()
})

it('ignores a recent unrelated click when a dialog opens without a trigger ref', () => {
  function Example({ open }: { open: boolean }) {
    return (
      <>
        <button>Unrelated</button>
        <button>Focused before opening</button>
        <Dialog open={open} onClose={() => {}} title="Confirm" />
      </>
    )
  }
  const { rerender } = render(<Example open={false} />)
  fireEvent.click(screen.getByRole('button', { name: 'Unrelated' }))
  const previous = screen.getByRole('button', {
    name: 'Focused before opening',
  })
  previous.focus()
  rerender(<Example open />)
  expect(screen.getByRole('dialog', { name: 'Confirm' })).toBeVisible()
  rerender(<Example open={false} />)
  expect(previous).toHaveFocus()
})

it('returns focus to the keyboard opener instead of an earlier click', () => {
  function Example() {
    const [open, setOpen] = useState(false)
    return (
      <>
        <button>Earlier click</button>
        <button onKeyDown={() => setOpen(true)}>Keyboard opener</button>
        <Dialog open={open} onClose={() => setOpen(false)} title="Confirm">
          <button>Inside</button>
        </Dialog>
      </>
    )
  }
  render(<Example />)
  fireEvent.click(screen.getByRole('button', { name: 'Earlier click' }))
  const opener = screen.getByRole('button', { name: 'Keyboard opener' })
  opener.focus()
  fireEvent.keyDown(opener, { key: 'Enter' })
  fireEvent(
    screen.getByRole('dialog'),
    new Event('cancel', { cancelable: true }),
  )
  expect(opener).toHaveFocus()
})

it('opens with a native click, navigates with arrows, closes on Escape', () => {
  render(
    <Menu
      label="Options"
      items={[
        { label: 'Edit', onSelect: () => {} },
        { label: 'Remove', onSelect: () => {} },
      ]}
    />,
  )
  const button = screen.getByRole('button', { name: 'Options' })
  fireEvent.click(button)
  expect(screen.getByRole('menuitem', { name: 'Edit' })).toHaveFocus()
  fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Edit' }), {
    key: 'ArrowDown',
  })
  expect(screen.getByRole('menuitem', { name: 'Remove' })).toHaveFocus()
  fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Remove' }), {
    key: 'Escape',
  })
  expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  expect(button).toHaveFocus()
})

it('opens with ArrowUp and focuses the last item', () => {
  render(
    <Menu
      label="Options"
      items={[
        { label: 'Edit', onSelect: () => {} },
        { label: 'Remove', onSelect: () => {} },
      ]}
    />,
  )
  fireEvent.keyDown(screen.getByRole('button', { name: 'Options' }), {
    key: 'ArrowUp',
  })
  expect(screen.getByRole('menuitem', { name: 'Remove' })).toHaveFocus()
})

it.each(['Enter', ' '])(
  'does not double toggle after %s activates the trigger',
  (key) => {
    render(
      <Menu label="Options" items={[{ label: 'Edit', onSelect: () => {} }]} />,
    )
    const button = screen.getByRole('button', { name: 'Options' })
    fireEvent.keyDown(button, { key })
    fireEvent.click(button)
    expect(screen.getByRole('menuitem', { name: 'Edit' })).toHaveFocus()
  },
)

it('dismisses the menu when keyboard focus leaves it', () => {
  render(
    <>
      <Menu label="Options" items={[{ label: 'Edit', onSelect: () => {} }]} />
      <button>Next control</button>
    </>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Options' }))
  const item = screen.getByRole('menuitem', { name: 'Edit' })
  fireEvent.blur(item, {
    relatedTarget: screen.getByRole('button', { name: 'Next control' }),
  })
  expect(screen.queryByRole('menu')).not.toBeInTheDocument()
})

it('links hint and error with aria-describedby and sets aria-invalid', () => {
  render(
    <Field id="name" label="Name" hint="Use your name" error="Required">
      <TextInput />
    </Field>,
  )
  const input = screen.getByRole('textbox', { name: 'Name' })
  expect(input).toHaveAccessibleDescription('Use your name Required')
  expect(input).toHaveAttribute('aria-invalid', 'true')
})

it('renders a captioned table with column headers', () => {
  render(
    <Table caption="Roster">
      <thead>
        <tr>
          <th scope="col">Name</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Avery</td>
        </tr>
      </tbody>
    </Table>,
  )
  expect(screen.getByRole('table', { name: 'Roster' })).toBeInTheDocument()
  expect(screen.getByRole('columnheader', { name: 'Name' })).toBeInTheDocument()
})

it('uses role=alert for errors only', () => {
  const { rerender } = render(<InlineAlert tone="info">Info</InlineAlert>)
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  rerender(<InlineAlert tone="error">Problem</InlineAlert>)
  expect(screen.getByRole('alert')).toHaveTextContent('Problem')
})
