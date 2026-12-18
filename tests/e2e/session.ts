import { encode } from 'next-auth/jwt'

const name = 'authjs.session-token'

export async function mintSessionCookie(user: {
  githubId: number
  name: string
  login: string
}): Promise<{
  name: typeof name
  value: string
  domain: '127.0.0.1'
  path: '/'
}> {
  const secret = process.env.AUTH_SECRET
  if (!secret) throw new Error('AUTH_SECRET is required to mint test sessions')

  const value = await encode({
    secret,
    salt: name,
    token: {
      sub: String(user.githubId),
      name: user.name,
      githubId: user.githubId,
      githubLogin: user.login,
      picture: null,
    },
    maxAge: 43200,
  })
  return { name, value, domain: '127.0.0.1', path: '/' }
}
