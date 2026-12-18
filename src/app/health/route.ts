// Read more: https://nextjs.org/docs/app/building-your-application/routing/route-handlers
export const dynamic = 'force-dynamic'
export const GET = async () => {
  return new Response('Hey! 👋\n', { status: 200 })
}
