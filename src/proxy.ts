/*
  📖 Proxy documentation:
  - Next.js
      https://nextjs.org/docs/app/api-reference/file-conventions/proxy
  - next-auth
      https://authjs.dev/reference/nextjs#in-middleware
*/

// Require authentication for all pages which are not excluded by the matcher
export { auth as proxy } from '@/auth'

export const config = {
  matcher: [
    /* Proxy is NOT applied to these request paths; these routes can be
      accessed without signing in:
      - API routes (/api/*, /health) and the sign-in page (/sign-in)
      - /invite/<token>, /invite/invalid and /invite/accept (accept checks its own session)
      - Static assets (more info: https://nextjs.org/docs/app/building-your-application/optimizing/static-assets)
        - /_next/static/*
        - /_next/image/*
        - ./assets/* (Files in the ./public/assets directory)
    */
    '/((?!api|health|sign-in|invite/[^/]+/?$|_next/static|_next/image|favicon.ico|assets).*)',
  ],
}
