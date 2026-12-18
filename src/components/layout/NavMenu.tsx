'use client'

import { usePathname } from 'next/navigation'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'

import { NARROW_QUERY, useMediaQuery } from './useMediaQuery'

import type { PropsWithChildren, RefObject } from 'react'

type NavMenu = {
  isNarrow: boolean
  isOpen: boolean
  toggle(): void
  close(): void
  menuButtonRef: RefObject<HTMLButtonElement | null>
}
const NavMenuContext = createContext<NavMenu | null>(null)

export function NavMenuProvider({ children }: PropsWithChildren) {
  const isNarrow = useMediaQuery(NARROW_QUERY)
  const [isOpen, setIsOpen] = useState(false)
  const pathname = usePathname()
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => setIsOpen(false), [])
  const toggle = useCallback(() => setIsOpen((open) => !open), [])

  useEffect(() => {
    close()
  }, [pathname, close])

  return (
    <NavMenuContext.Provider
      value={{ isNarrow, isOpen, toggle, close, menuButtonRef }}
    >
      {children}
    </NavMenuContext.Provider>
  )
}

export function useNavMenu(): NavMenu {
  const menu = useContext(NavMenuContext)
  if (!menu) throw new Error('useNavMenu must be used within NavMenuProvider')
  return menu
}
