'use client'

import { ChevronLeft, ChevronRight, Maximize, Minimize } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/Button'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { LoadingState } from '@/components/states'
import { lessons, weekNumber } from '@/features/curriculum/lessons'
import { slideAfterKey } from './navigation'
import { loadPdf } from './pdf'
import styles from './Presenter.module.css'

import type { Deck } from '@/server/storage/decks'
import type { PdfDocument } from './pdf'

type Loaded = { deck: Deck; pdf: PdfDocument }
type PresenterState =
  | { status: 'loading' }
  | { status: 'failed'; lessonId?: string }
  | ({ status: 'ready' } & Loaded)

const INTERACTIVE =
  'button, a, input, select, textarea, [role="button"], [contenteditable]:not([contenteditable="false"])'

async function openDeck(deckId: string): Promise<Loaded> {
  const response = await fetch(`/api/decks/${deckId}`, { cache: 'no-store' })
  if (!response.ok) throw new Error('Unable to load deck')
  const deck = (await response.json()) as Deck
  try {
    const pdf = await loadPdf({ url: `/api/decks/${deckId}/file` })
    return { deck, pdf }
  } catch (cause) {
    throw Object.assign(new Error('Unable to read deck'), {
      lessonId: deck.lessonId,
      cause,
    })
  }
}

export function Presenter({ deckId }: { deckId: string }) {
  return <DeckPresenter key={deckId} deckId={deckId} />
}

function DeckPresenter({ deckId }: { deckId: string }) {
  const [state, setState] = useState<PresenterState>({ status: 'loading' })

  useEffect(() => {
    let active = true
    let opened: PdfDocument | null = null
    openDeck(deckId)
      .then((loaded) => {
        if (!active) return loaded.pdf.destroy()
        opened = loaded.pdf
        setState({ status: 'ready', ...loaded })
      })
      .catch((error: { lessonId?: string }) => {
        if (active) setState({ status: 'failed', lessonId: error.lessonId })
      })
    return () => {
      active = false
      opened?.destroy()
    }
  }, [deckId])

  if (state.status === 'loading') {
    return (
      <div className={styles.message}>
        <LoadingState label="Loading slides…" rows={1} />
      </div>
    )
  }
  if (state.status === 'failed') return <DeckError lessonId={state.lessonId} />
  return <Slides deck={state.deck} pdf={state.pdf} />
}

function DeckError({ lessonId }: { lessonId?: string }) {
  return (
    <div className={styles.message}>
      <p role="alert">This deck could not be opened.</p>
      <ButtonLink
        variant="secondary"
        href={
          lessonId
            ? `/present?lesson=${encodeURIComponent(lessonId)}`
            : '/present'
        }
      >
        Back to presentation setup
      </ButtonLink>
    </div>
  )
}

type SlideCache = {
  boxKey: string
  slides: Map<number, Promise<HTMLCanvasElement>>
}

/** Copies a finished render onto the visible canvas in one step, so it never shows blank. */
function copyToScreen(
  finished: HTMLCanvasElement,
  visible: HTMLCanvasElement | null,
) {
  if (!visible) return
  const context = visible.getContext('2d')
  if (!context) return
  visible.width = finished.width
  visible.height = finished.height
  visible.style.width = finished.style.width
  visible.style.height = finished.style.height
  context.drawImage(finished, 0, 0)
  visible.dataset.rendered = 'true'
}

function Slides({ deck, pdf }: Loaded) {
  const [slide, setSlide] = useState(1)
  const rootRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [resizes, setResizes] = useState(0)
  const [slideFailed, setSlideFailed] = useState(false)
  const [fullscreenFailed, setFullscreenFailed] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const slideCache = useRef<SlideCache>({ boxKey: '', slides: new Map() })
  const total = pdf.numPages

  const slideRef = useRef(slide)
  slideRef.current = slide

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.target as Element | null)?.closest?.(INTERACTIVE)) return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const next = slideAfterKey(slideRef.current, event.key, total)
      if (next === null) return
      event.preventDefault()
      setSlide(next)
    }
    const onResize = () => setResizes((count) => count + 1)
    const onFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === rootRef.current)
      onResize()
    }
    document.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', onResize)
    document.addEventListener('fullscreenchange', onFullscreenChange)
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(onResize)
    if (stageRef.current) observer?.observe(stageRef.current)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', onResize)
      document.removeEventListener('fullscreenchange', onFullscreenChange)
      observer?.disconnect()
    }
  }, [total])

  // Show the current slide from its finished offscreen render, and have the
  // next one ready. Each slide renders on its own canvas, so renders never
  // share a canvas; only the latest requested slide reaches the screen.
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return undefined
    canvasRef.current?.removeAttribute('data-rendered')
    const box = {
      width: stage.clientWidth,
      height: stage.clientHeight,
    }
    const cache = slideCache.current
    const boxKey = `${box.width}x${box.height}`
    if (cache.boxKey !== boxKey) {
      cache.boxKey = boxKey
      cache.slides.clear()
    }
    for (const page of [...cache.slides.keys()]) {
      if (Math.abs(page - slide) > 1) cache.slides.delete(page)
    }

    function renderSlide(page: number) {
      const cached = cache.slides.get(page)
      if (cached) return cached
      const offscreen = document.createElement('canvas')
      const rendered = pdf
        .renderPage(page, offscreen, box)
        .then(() => offscreen)
      cache.slides.set(page, rendered)
      rendered.catch(() => {
        if (cache.slides.get(page) === rendered) cache.slides.delete(page)
      })
      return rendered
    }

    let latest = true
    renderSlide(slide)
      .then((finished) => {
        if (!latest) return
        copyToScreen(finished, canvasRef.current)
        setSlideFailed(false)
      })
      .catch(() => {
        if (latest) setSlideFailed(true)
      })
    if (slide < total) renderSlide(slide + 1).catch(() => undefined)

    return () => {
      latest = false
    }
  }, [pdf, slide, total, resizes])

  function handleStageClick(event: React.MouseEvent<HTMLDivElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect()
    const inLeftThird = event.clientX - left < width / 3
    setSlide(
      (current) =>
        slideAfterKey(
          current,
          inLeftThird ? 'ArrowLeft' : 'ArrowRight',
          total,
        ) ?? current,
    )
  }

  async function startPresenting() {
    const stage = rootRef.current
    if (!stage) return
    try {
      if (!stage.requestFullscreen) throw new Error('Fullscreen unavailable')
      await stage.requestFullscreen()
      setFullscreenFailed(false)
    } catch {
      setFullscreenFailed(true)
    }
    // The button keeps focus otherwise, and keys on it never reach the slides.
    stage.focus()
  }

  async function exitFullscreen() {
    try {
      await document.exitFullscreen()
      rootRef.current?.focus()
    } catch {
      // The browser may refuse to leave full screen; keep the controls usable.
    }
  }

  const lesson = lessons.find((item) => item.id === deck.lessonId)
  const week = weekNumber(deck.lessonId)

  return (
    <div
      ref={rootRef}
      data-testid="presenter-root"
      className={styles.presenter}
      tabIndex={-1}
    >
      <header className={styles.header}>
        <div>
          <h1>{deck.name}</h1>
          <p>
            Week {week}: {lesson?.title}
          </p>
        </div>
        <ButtonLink
          variant="secondary"
          size="sm"
          href={`/present?lesson=${encodeURIComponent(deck.lessonId)}`}
        >
          Exit
        </ButtonLink>
      </header>
      <div
        ref={stageRef}
        data-testid="presenter-stage"
        className={styles.stage}
        onClick={handleStageClick}
      >
        <canvas ref={canvasRef} aria-hidden="true" />
        <div className={styles.overlay}>
          {slideFailed && (
            <p role="alert" className={styles.overlayError}>
              This slide could not be shown.
            </p>
          )}
        </div>
      </div>
      <footer className={styles.footer}>
        {fullscreenFailed && (
          <p role="status">
            Full screen isn't available here. Use the arrow keys to move between
            slides.
          </p>
        )}
        <div className={styles.controls}>
          <Button
            variant="secondary"
            size="sm"
            aria-label="Previous slide"
            disabled={slide === 1}
            onClick={() => setSlide((current) => Math.max(1, current - 1))}
          >
            <ChevronLeft size={16} aria-hidden /> Previous
          </Button>
          <span aria-live="polite">
            Slide {slide} of {total}
          </span>
          <Button
            variant="secondary"
            size="sm"
            aria-label="Next slide"
            disabled={slide === total}
            onClick={() => setSlide((current) => Math.min(total, current + 1))}
          >
            Next <ChevronRight size={16} aria-hidden />
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              void (isFullscreen ? exitFullscreen() : startPresenting())
            }
          >
            {isFullscreen ? (
              <Minimize size={16} aria-hidden />
            ) : (
              <Maximize size={16} aria-hidden />
            )}
            {isFullscreen ? 'Exit full screen' : 'Full screen'}
          </Button>
        </div>
        <p className={styles.hint}>
          →, Space or click: next · ←: previous
          {isFullscreen && ' · Esc: exit full screen'}
        </p>
      </footer>
    </div>
  )
}
