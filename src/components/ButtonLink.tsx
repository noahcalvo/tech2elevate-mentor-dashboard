'use client'
import { ButtonLink as PrimitiveButtonLink } from '@/components/ui/ButtonLink'
import type { ReactNode } from 'react'

type ButtonLinkProps = {
  href: string
  children: ReactNode
  variant?: 'primary' | 'secondary' | 'ghost' | 'ghost-neutral' | 'destructive'
  size?: 'sm' | 'md' | 'lg'
}
export const ButtonLink = ({
  href,
  children,
  variant = 'secondary',
  size,
}: ButtonLinkProps) => (
  <PrimitiveButtonLink
    href={href}
    variant={
      variant === 'destructive'
        ? 'danger'
        : variant === 'ghost' || variant === 'ghost-neutral'
          ? 'quiet'
          : variant
    }
    size={size === 'lg' ? 'md' : size}
  >
    {children}
  </PrimitiveButtonLink>
)
