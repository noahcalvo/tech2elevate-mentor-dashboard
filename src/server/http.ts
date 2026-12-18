import { ForbiddenError, UnauthorizedError } from './authErrors'
import { StorageNotConfiguredError } from './decks/files'
import { DeckNotFoundError, LessonNotFoundError } from './storage/decks'
import { InviteNotFoundError, InviteNotValidError } from './storage/invites'
import { LastAdminError, MemberNotFoundError } from './storage/memberships'
import {
  InvalidLessonError,
  SchoolConflictError,
  SchoolNameConflictError,
  SchoolNotFoundError,
} from './storage/schools'
import {
  InvalidReviewError,
  ReviewConflictError,
  StudentConflictError,
  StudentNotFoundError,
} from './storage/students'

export class InvalidInputError extends Error {}
export class PayloadTooLargeError extends Error {}

export function inviteLinkBase(request: Request): URL {
  const { origin } = new URL(process.env.AUTH_URL || request.url)
  return new URL('/invite/', origin)
}

export async function readBodyWithLimit(request: Request, maxBytes: number) {
  const chunks: Uint8Array[] = []
  let total = 0
  const reader = request.body?.getReader()
  while (reader) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel()
      throw new PayloadTooLargeError()
    }
    chunks.push(value)
  }
  const body = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    body.set(chunk, offset)
    offset += chunk.byteLength
  }
  return body
}

export function requireJson(request: Request) {
  if (
    request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !==
    'application/json'
  ) {
    throw new InvalidInputError()
  }
}

export async function respond(operation: () => Promise<Response>) {
  try {
    return await operation()
  } catch (error) {
    if (error instanceof StudentConflictError) {
      return Response.json(
        { error: 'Student changed since it was loaded' },
        { status: 409 },
      )
    }
    if (error instanceof ReviewConflictError) {
      return Response.json(
        { error: 'Review changed since it was loaded' },
        { status: 409 },
      )
    }
    if (error instanceof SchoolConflictError) {
      return Response.json(
        { error: 'School changed since it was loaded' },
        { status: 409 },
      )
    }
    if (error instanceof LastAdminError) {
      return Response.json(
        { error: 'A school needs at least one admin' },
        { status: 409 },
      )
    }
    if (error instanceof SchoolNameConflictError) {
      return Response.json(
        { error: 'A school with this name already exists' },
        { status: 409 },
      )
    }
    if (error instanceof MemberNotFoundError) {
      return Response.json({ error: 'Member not found' }, { status: 404 })
    }
    if (error instanceof InviteNotFoundError) {
      return Response.json({ error: 'Invite not found' }, { status: 404 })
    }
    if (error instanceof InviteNotValidError) {
      return Response.json(
        { error: "This invite link isn't valid anymore." },
        { status: 400 },
      )
    }
    if (error instanceof UnauthorizedError) {
      return Response.json(
        { error: 'Authentication required' },
        { status: 401 },
      )
    }
    if (error instanceof ForbiddenError) {
      return Response.json({ error: 'Not allowed' }, { status: 403 })
    }
    if (
      error instanceof InvalidInputError ||
      error instanceof InvalidReviewError ||
      error instanceof InvalidLessonError ||
      error instanceof SyntaxError
    ) {
      return Response.json({ error: 'Invalid input' }, { status: 400 })
    }
    if (error instanceof PayloadTooLargeError) {
      return Response.json({ error: 'File is too large' }, { status: 413 })
    }
    if (error instanceof StorageNotConfiguredError) {
      return Response.json(
        { error: 'Slide deck storage is not configured' },
        { status: 503 },
      )
    }
    if (error instanceof LessonNotFoundError) {
      return Response.json({ error: 'Lesson not found' }, { status: 404 })
    }
    if (error instanceof DeckNotFoundError) {
      return Response.json({ error: 'Deck not found' }, { status: 404 })
    }
    if (error instanceof StudentNotFoundError) {
      return Response.json({ error: 'Student not found' }, { status: 404 })
    }
    if (error instanceof SchoolNotFoundError) {
      return Response.json({ error: 'School not found' }, { status: 404 })
    }
    return Response.json(
      { error: 'Unable to complete request' },
      { status: 500 },
    )
  }
}

export function isSchoolIdFormat(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value !== 'all' &&
    value.length > 0 &&
    value.length <= 64 &&
    /^[A-Za-z0-9_-]+$/.test(value)
  )
}

export function studentInput(value: unknown, trim = true) {
  if (!value || typeof value !== 'object') throw new InvalidInputError()
  const { name, mentorName, schoolId } = value as Record<string, unknown>
  if (
    typeof name !== 'string' ||
    typeof mentorName !== 'string' ||
    !name.trim() ||
    !mentorName.trim() ||
    name.length > 200 ||
    mentorName.length > 200 ||
    !isSchoolIdFormat(schoolId)
  ) {
    throw new InvalidInputError()
  }
  return trim
    ? { name: name.trim(), mentorName: mentorName.trim(), schoolId }
    : { name, mentorName, schoolId }
}
