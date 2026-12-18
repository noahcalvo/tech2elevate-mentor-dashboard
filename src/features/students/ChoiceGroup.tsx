'use client'

import { Check } from 'lucide-react'
import { useId } from 'react'
import styles from './ChoiceGroup.module.css'

import type { ReactNode } from 'react'

type ChoiceGroupProps<T extends string> = {
  legend: ReactNode
  name: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  hint?: ReactNode
}

export function ChoiceGroup<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  hint,
}: ChoiceGroupProps<T>) {
  const hintId = useId()

  return (
    <fieldset
      className={styles.group}
      aria-describedby={hint ? hintId : undefined}
    >
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles.options}>
        {options.map((option) => {
          const checked = option.value === value
          return (
            <label key={option.value} className={styles.choice}>
              <input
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
      </div>
      {hint && (
        <small id={hintId} className={styles.hint}>
          {hint}
        </small>
      )}
    </fieldset>
  )
}
