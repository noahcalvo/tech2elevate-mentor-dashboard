import { signIn } from '@/auth'
import { Button } from '@/components/ui/Button'
import styles from './page.module.css'

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>
}) {
  const { error } = await searchParams

  async function signInWithGithub() {
    'use server'
    await signIn('github', { redirectTo: '/' })
  }

  return (
    <main className={styles.page}>
      <h1>Sign in to tech2elevate</h1>
      {error === 'AccessDenied' ? (
        <p role="alert">
          Your GitHub account doesn&apos;t have access yet. Ask a school admin
          for an invite link.
        </p>
      ) : error ? (
        <p role="alert">An error occurred during authentication.</p>
      ) : null}
      <form action={signInWithGithub}>
        <Button type="submit">Sign in with GitHub</Button>
      </form>
    </main>
  )
}
