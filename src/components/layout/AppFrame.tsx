'use client'

import { usePathname } from 'next/navigation'
import type { PropsWithChildren } from 'react'
import { Header } from './Header'
import { SideNavigation } from './SideNavigation'
import { NavMenuProvider } from './NavMenu'
import { BetaNotice } from './BetaNotice'
import styles from './AppFrame.module.css'

export function isStageRoute(pathname: string): boolean {
  return /^\/present\/[^/]+\/?$/.test(pathname)
}

export function AppFrame({ children }: PropsWithChildren) {
  const pathname = usePathname()
  if (isStageRoute(pathname))
    return <div className={styles.stage}>{children}</div>
  return (
    <NavMenuProvider>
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
  )
}
