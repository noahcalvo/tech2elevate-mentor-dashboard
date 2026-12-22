'use client'

import { Check } from 'lucide-react'
import { useId, useRef } from 'react'
import { Button } from '@/components/ui/Button'
import styles from './ChoiceGroup.module.css'

import type { ReactNode } from 'react'

type ChoiceGroupProps<T extends string> = {
  legend: ReactNode
  name: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  /** Lets the user remove their choice. Omit when a choice is always required. */
  onClear?: () => void
  hint?: ReactNode
}

export function ChoiceGroup<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  onClear,
  hint,
}: ChoiceGroupProps<T>) {
  const hintId = useId()
  const firstInput = useRef<HTMLInputElement>(null)
  const hasChoice = options.some((option) => option.value === value)

  function clear() {
    // The Clear button disappears, so keep keyboard focus in the group.
    firstInput.current?.focus()
    onClear?.()
  }

  return (
    <fieldset
      className={styles.group}
      aria-describedby={hint ? hintId : undefined}
    >
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles.options}>
        {options.map((option, index) => {
          const checked = option.value === value
          return (
            <label key={option.value} className={styles.choice}>
              <input
                ref={index === 0 ? firstInput : undefined}
                type="radio"
                className="sr-only"
                name={name}
                value={option.value}
                checked={checked}
                onChange={() => onChange(option.value)}
              />
              <span className={styles.pill}>
                {checked && <Check size={15} aria-hidden />}
                {option.label}
              </span>
            </label>
          )
        })}
        {onClear && hasChoice && (
          <Button variant="quiet" size="sm" onClick={clear}>
            Clear choice
          </Button>
        )}
      </div>
      {hint && (
        <small id={hintId} className={styles.hint}>
          {hint}
        </small>
      )}
    </fieldset>
  )
}
