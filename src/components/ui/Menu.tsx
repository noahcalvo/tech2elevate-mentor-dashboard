'use client'
import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import styles from './Menu.module.css'
type Item = { label: string; onSelect: () => void; disabled?: boolean }
type Props = {
  label: string
  items: Item[]
  triggerContent?: ReactNode
  className?: string
  placement?: 'top' | 'bottom'
}
export function Menu({
  label,
  items,
  triggerContent,
  className = '',
  placement = 'bottom',
}: Props) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const focusLast = useRef(false)
  const id = useId()
  useEffect(() => {
    if (open) {
      const nodes =
        menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')
      nodes?.[focusLast.current ? nodes.length - 1 : 0]?.focus()
    }
  }, [open])
  useEffect(() => {
    if (!open) return undefined
    const dismiss = (event: PointerEvent) => {
      if (
        !menu.current?.contains(event.target as Node) &&
        !button.current?.contains(event.target as Node)
      )
        setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [open])
  const close = () => {
    setOpen(false)
    button.current?.focus()
  }
  const navigate = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
      return
    }
    const nodes = Array.from(
      menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ??
        [],
    )
    if (!nodes.length) return
    const current = nodes.indexOf(document.activeElement as HTMLButtonElement)
    let index = current
    if (event.key === 'ArrowDown') index = (current + 1) % nodes.length
    else if (event.key === 'ArrowUp')
      index = (current + nodes.length - 1) % nodes.length
    else if (event.key === 'Home') index = 0
    else if (event.key === 'End') index = nodes.length - 1
    else return
    event.preventDefault()
    nodes[index].focus()
  }
  return (
    <div className={`${styles.container} ${className}`}>
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={label}
        onClick={() => {
          focusLast.current = false
          setOpen((value) => !value)
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            focusLast.current = event.key === 'ArrowUp'
            setOpen(true)
          }
        }}
        className={styles.trigger}
      >
        {triggerContent ?? label}
      </button>
      {open && (
        <div
          ref={menu}
          id={id}
          role="menu"
          aria-label={label}
          onKeyDown={navigate}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget))
              setOpen(false)
          }}
          className={`${styles.menu} ${placement === 'top' ? styles.menuTop : ''}`}
        >
          {items.map((item, i) => (
            <button
              key={`${item.label}-${i}`}
              role="menuitem"
              tabIndex={-1}
              aria-disabled={item.disabled || undefined}
              type="button"
              className={styles.item}
              onClick={() => {
                if (!item.disabled) {
                  close()
                  item.onSelect()
                }
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
