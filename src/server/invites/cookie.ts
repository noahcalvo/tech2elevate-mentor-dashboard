import { cookies } from 'next/headers'

export const INVITE_COOKIE = 'invite_token'

function inviteCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge,
  }
}

export async function setInviteCookie(token: string): Promise<void> {
  ;(await cookies()).set(INVITE_COOKIE, token, inviteCookieOptions(600))
}

export async function readInviteCookie(): Promise<string | null> {
  return (await cookies()).get(INVITE_COOKIE)?.value ?? null
}

export async function clearInviteCookie(): Promise<void> {
  ;(await cookies()).set(INVITE_COOKIE, '', inviteCookieOptions(0))
}
