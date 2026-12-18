'use client'

import { ChevronDown, ChevronUp } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Panel } from '@/components/ui/Panel'
import { coachingPractices } from './coachingPractices'
import styles from './Curriculum.module.css'

export function MentorGuide() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    function openForHash() {
      if (window.location.hash === '#mentor-guide') setOpen(true)
    }
    openForHash()
    window.addEventListener('hashchange', openForHash)
    return () => window.removeEventListener('hashchange', openForHash)
  }, [])
  return (
    <Panel id="mentor-guide" className={styles.guide}>
      <h2 className={styles.guideHeading}>
        <Button
          variant="quiet"
          className={styles.guideToggle}
          aria-expanded={open}
          aria-controls="mentor-guide-content"
          onClick={() => setOpen((value) => !value)}
        >
          Mentor guide
          {open ? (
            <ChevronUp size={18} aria-hidden />
          ) : (
            <ChevronDown size={18} aria-hidden />
          )}
        </Button>
      </h2>
      <div id="mentor-guide-content" hidden={!open}>
        <ul className={styles.practices} role="list">
          {coachingPractices.map(({ title, detail, prompt }) => (
            <li key={title}>
              <h3>{title}</h3>
              <p>{detail}</p>
              <p className={styles.practicePrompt}>
                <span>Try saying</span>“{prompt}”
              </p>
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  )
}
