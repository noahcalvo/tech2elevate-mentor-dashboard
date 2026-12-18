'use client'
import {
  Children,
  createContext,
  isValidElement,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'
import type { ButtonHTMLAttributes, KeyboardEvent, ReactNode } from 'react'
import { Button } from './ui/Button'
import styles from './ClientMenu.module.css'

type ItemProps = Pick<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children' | 'onClick'
>
type ToggleProps = ItemProps &
  Pick<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'>
type MenuContextValue = {
  open: boolean
  toggle(): void
  close(restoreFocus?: boolean): void
}
const MenuContext = createContext<MenuContextValue | null>(null)

function Item({ onClick, children }: ItemProps) {
  const context = useContext(MenuContext)
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      className={styles.item}
      onClick={(event) => {
        onClick?.(event)
        context?.close(true)
      }}
    >
      {children}
    </button>
  )
}
function Toggle({ onClick, ...rest }: ToggleProps) {
  const context = useContext(MenuContext)
  return (
    <Button
      {...rest}
      variant="quiet"
      aria-haspopup="menu"
      aria-expanded={context?.open}
      onClick={(event) => {
        onClick?.(event)
        if (!event.defaultPrevented) context?.toggle()
      }}
    />
  )
}
function ClientMenu({
  children,
  isOpen,
  onClose,
}: {
  children?: ReactNode
  isOpen?: boolean
  onClose?: () => void
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false)
  const open = isOpen ?? uncontrolledOpen
  const root = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (open)
      menu.current
        ?.querySelector<HTMLButtonElement>('[role="menuitem"]')
        ?.focus()
  }, [open])
  function close(restoreFocus = false) {
    if (isOpen === undefined) setUncontrolledOpen(false)
    onClose?.()
    if (restoreFocus)
      root.current
        ?.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')
        ?.focus()
  }
  useEffect(() => {
    if (!open) return undefined
    const dismiss = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) {
        if (isOpen === undefined) setUncontrolledOpen(false)
        onClose?.()
      }
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [open, isOpen, onClose])
  const nodes = Children.toArray(children)
  const trigger = nodes.filter(
    (child) => isValidElement(child) && child.type === Toggle,
  )
  const items = nodes.filter(
    (child) => !(isValidElement(child) && child.type === Toggle),
  )
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close(true)
      return
    }
    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]',
      ),
    )
    if (!buttons.length) return
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      buttons[
        (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) %
          buttons.length
      ]?.focus()
    }
  }
  return (
    <MenuContext.Provider
      value={{
        open,
        toggle: () => {
          if (open) close()
          else if (isOpen === undefined) setUncontrolledOpen(true)
        },
        close,
      }}
    >
      <div className={styles.root} ref={root}>
        {trigger}
        {open && (
          <div
            ref={menu}
            role="menu"
            className={styles.menu}
            onKeyDown={navigate}
          >
            {items}
          </div>
        )}
      </div>
    </MenuContext.Provider>
  )
}
ClientMenu.Item = Item
ClientMenu.Toggle = Toggle
export { ClientMenu as Menu }
