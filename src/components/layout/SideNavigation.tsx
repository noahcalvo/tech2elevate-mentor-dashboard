'use client'
import {
  BookOpen,
  GraduationCap,
  Home,
  School,
  Users,
  UsersRound,
} from 'lucide-react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useRef } from 'react'
import { signOutAction } from '@/app/sign-in/actions'
import { useLeaveGuard } from '@/components/UnsavedChanges'
import { useViewer } from '@/components/ViewerProvider'
import { Avatar } from '@/components/ui/Avatar'
import { Dialog } from '@/components/ui/Dialog'
import { Menu } from '@/components/ui/Menu'
import { useNavMenu } from './NavMenu'
import styles from './SideNavigation.module.css'

export const navigationItems = [
  { href: '/', label: 'Overview', icon: Home },
  { href: '/curriculum', label: 'Curriculum', icon: BookOpen },
  { href: '/students', label: 'Students', icon: UsersRound },
  { href: '/present', label: 'Teach', icon: GraduationCap },
] as const
export function isActiveRoute(href: string, pathname: string) {
  const path = pathname.replace(/\/$/, '') || '/'
  return href === '/' || href === '/schools' || peopleSchoolId(href)
    ? path === href
    : path === href || path.startsWith(`${href}/`)
}

export function peopleSchoolId(pathname: string) {
  return /^\/schools\/([\w-]+)\/people\/?$/.exec(pathname)?.[1]
}

export const SideNavigation = () => {
  const pathname = usePathname()
  const selected = useSearchParams().get('school')
  const viewer = useViewer()
  const leaveGuard = useLeaveGuard()
  const { isNarrow, isOpen, close, menuButtonRef, toggle } = useNavMenu()
  const form = useRef<HTMLFormElement>(null)
  const admins = viewer.memberships.filter(
    (membership) => membership.role === 'admin',
  )
  const peopleSchool = peopleSchoolId(pathname)
  const adminSchool =
    (peopleSchool &&
    (viewer.programOwner ||
      admins.some((membership) => membership.schoolId === peopleSchool))
      ? peopleSchool
      : undefined) ??
    admins.find((membership) => membership.schoolId === selected)?.schoolId ??
    admins[0]?.schoolId
  const link = (href: string, label: string, Icon: typeof Home) => (
    <Link
      key={href}
      href={href}
      className={`${styles.link} ${isActiveRoute(href, pathname) ? styles.active : ''}`}
      aria-current={isActiveRoute(href, pathname) ? 'page' : undefined}
      onClickCapture={leaveGuard}
      onClick={(event) => {
        // Closing in the capture phase removes the link before Next.js handles
        // the click, which causes a full page load. Clicks that open a new tab
        // leave this page, and its dialog, as they are.
        const opensElsewhere =
          event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
        if (isNarrow && !opensElsewhere) close()
      }}
    >
      <Icon size={18} aria-hidden />
      {label}
    </Link>
  )
  const content = (
    <>
      <Link href="/" className={styles.logo} onClickCapture={leaveGuard}>
        tech2elevate
      </Link>
      <nav aria-label="Primary Navigation" id="mainNavigation" tabIndex={-1}>
        <div className={styles.label}>Workspace</div>
        {navigationItems
          .slice(0, 3)
          .map((item) => link(item.href, item.label, item.icon))}
        <div className={styles.label}>Teaching</div>
        {link('/present', 'Teach', GraduationCap)}
        {adminSchool &&
          link(
            `/schools/${encodeURIComponent(adminSchool)}/people`,
            'People',
            Users,
          )}
        {viewer.programOwner && link('/schools', 'Schools', School)}
      </nav>
      <div className={styles.account}>
        <form ref={form} action={signOutAction} />
        <Menu
          label={viewer.name}
          placement="top"
          triggerContent={
            <>
              <Avatar name={viewer.name} decorative />
              <span>{viewer.name}</span>
            </>
          }
          items={[
            {
              label: 'Sign out',
              onSelect: () => form.current?.requestSubmit(),
            },
          ]}
        />
      </div>
    </>
  )
  if (isNarrow)
    return (
      <>
        {!isOpen && <span id="mainNavigation" tabIndex={-1} onFocus={toggle} />}
        <Dialog
          open={isOpen}
          title="Navigation"
          onClose={close}
          returnFocusRef={menuButtonRef}
          footer={
            <button type="button" onClick={close}>
              Close navigation
            </button>
          }
        >
          {content}
        </Dialog>
      </>
    )
  return <aside className={styles.sidebar}>{content}</aside>
}
