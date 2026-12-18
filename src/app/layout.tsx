import '@fontsource-variable/inter/index.css'
import '../styles/tokens.css'
import '../styles/global.css'

import type { PropsWithChildren } from 'react'

export const metadata = {
  title: 'tech2elevate | Mentor workspace',
  description:
    'Internal tech2elevate workspace for mentors supporting student learning.',
  icons: {
    icon: [
      {
        rel: 'icon',
        sizes: '32x32',
        url: '/favicon.ico',
      },
      {
        rel: 'icon',
        sizes: '16x16',
        url: '/favicon-16x16.png',
      },
    ],
    apple: [
      {
        rel: 'apple-icon',
        sizes: '180x180',
        url: 'apple-icon.png',
      },
    ],
    chrome: [
      {
        rel: 'icon',
        sizes: '192x192',
        url: '/favicon-192x192.png',
      },
      {
        rel: 'icon',
        sizes: '512x512',
        url: '/favicon-512x512.png',
      },
    ],
  },
}

const RootLayout = ({ children }: PropsWithChildren) => {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}

export default RootLayout
