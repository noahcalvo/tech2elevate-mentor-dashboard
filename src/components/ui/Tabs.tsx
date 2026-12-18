'use client'
import { useId, useRef } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import styles from './Tabs.module.css'
type Tab = { value: string; label: ReactNode; content: ReactNode }
type Props = {
  label: string
  value: string
  onChange: (value: string, opener: HTMLButtonElement) => void
  tabs: Tab[]
}
export function Tabs({ label, value, onChange, tabs }: Props) {
  const id = useId()
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const move = (event: KeyboardEvent, index: number) => {
    let next = index
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length
    else if (event.key === 'ArrowLeft')
      next = (index + tabs.length - 1) % tabs.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = tabs.length - 1
    else return
    event.preventDefault()
    const opener = refs.current[next]
    if (!opener) return
    opener.focus()
    onChange(tabs[next].value, opener)
  }
  return (
    <>
      <div role="tablist" aria-label={label} className={styles.tabs}>
        {tabs.map((tab, i) => (
          <button
            key={tab.value}
            ref={(node) => {
              refs.current[i] = node
            }}
            type="button"
            role="tab"
            id={`${id}-tab-${i}`}
            aria-controls={`${id}-panel-${i}`}
            aria-selected={value === tab.value}
            tabIndex={value === tab.value ? 0 : -1}
            onClick={(event) => onChange(tab.value, event.currentTarget)}
            onKeyDown={(event) => move(event, i)}
            className={styles.tab}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab, i) => (
        <div
          key={tab.value}
          role="tabpanel"
          id={`${id}-panel-${i}`}
          aria-labelledby={`${id}-tab-${i}`}
          hidden={value !== tab.value}
          tabIndex={0}
        >
          {tab.content}
        </div>
      ))}
    </>
  )
}
