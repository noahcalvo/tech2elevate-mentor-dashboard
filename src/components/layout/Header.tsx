'use client'
import { Menu as MenuIcon } from 'lucide-react'
import { usePathname } from 'next/navigation'
import { Breadcrumbs } from '@/components/ui/Breadcrumbs'
import { TextLink } from '@/components/ui/TextLink'
import { useLeaveGuard } from '@/components/UnsavedChanges'
import { useNavMenu } from './NavMenu'
import { isActiveRoute, peopleSchoolId } from './SideNavigation'
import styles from './Header.module.css'

const labels: Record<string, string> = {
  '/': 'Overview',
  '/curriculum': 'Curriculum',
  '/students': 'Students',
  '/present': 'Teach',
  '/schools': 'Schools',
}
export const Header = () => {
  const path = usePathname()
  const leaveGuard = useLeaveGuard()
  const { isNarrow, isOpen, toggle, menuButtonRef } = useNavMenu()
  const section = Object.keys(labels).find((key) => isActiveRoute(key, path))
  const label = peopleSchoolId(path) ? 'People' : section && labels[section]
  return (
    <header className={styles.topbar}>
      {isNarrow && (
        <button
          type="button"
          className={styles.menu}
          ref={menuButtonRef}
          onClick={toggle}
          aria-expanded={isOpen}
          aria-haspopup="dialog"
        >
          <MenuIcon size={18} aria-hidden /> Menu
        </button>
      )}
      <div onClickCapture={leaveGuard}>
        {label ? (
          <Breadcrumbs items={[{ label: 'Workspace', href: '/' }, { label }]} />
        ) : (
          <TextLink href="/">Workspace</TextLink>
        )}
      </div>
    </header>
  )
}
