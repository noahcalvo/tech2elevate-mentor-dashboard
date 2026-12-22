'use client'

import { usePathname } from 'next/navigation'
import type { PropsWithChildren } from 'react'
import { Header } from './Header'
import { SideNavigation } from './SideNavigation'
import { NavMenuProvider } from './NavMenu'
import { BetaNotice } from './BetaNotice'
import {
  HeadingFocusAfterMenu,
  HeadingFocusContext,
  useHeadingFocusOnNavigation,
} from './useHeadingFocus'
import styles from './AppFrame.module.css'

export function isStageRoute(pathname: string): boolean {
  return /^\/present\/[^/]+\/?$/.test(pathname)
}

export function AppFrame({ children }: PropsWithChildren) {
  const pathname = usePathname()
  const isStage = isStageRoute(pathname)
  const headingFocus = useHeadingFocusOnNavigation(pathname, !isStage)
  if (isStage) return <div className={styles.stage}>{children}</div>
  return (
    <HeadingFocusContext.Provider value={headingFocus}>
      <NavMenuProvider>
        <HeadingFocusAfterMenu />
        <div className={styles.shell}>
          <a href="#mainNavigation" className={styles.skip}>
            Skip to navigation
          </a>
          <a href="#mainContent" className={styles.skip}>
            Skip to main content
          </a>
          <SideNavigation />
          <div className={styles.main}>
            <Header />
            <BetaNotice />
            <main id="mainContent" tabIndex={-1} className={styles.content}>
              {children}
            </main>
          </div>
        </div>
      </NavMenuProvider>
    </HeadingFocusContext.Provider>
  )
}
