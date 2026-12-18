'use client'

import { Play } from 'lucide-react'
import { ButtonLink } from '@/components/ui/ButtonLink'
import { useEffect, useRef, useState } from 'react'
import { formatDeckSize } from '@/features/decks/format'
import { loadPdf } from '@/features/decks/pdf'
import type { PdfDocument } from '@/features/decks/pdf'
import type { Deck } from '@/server/storage/decks'
import styles from './DeckPreview.module.css'

export function DeckPreview({ deck }: { deck: Deck }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    canvasRef.current?.removeAttribute('data-rendered')
    let active = true
    let pdf: PdfDocument | null = null
    let observer: ResizeObserver | null = null
    async function start() {
      try {
        const document = await loadPdf({ url: `/api/decks/${deck.id}/file` })
        if (!active) {
          document.destroy()
          return
        }
        pdf = document
        let drawing = false
        let redraw = false
        const draw = async () => {
          if (drawing) {
            redraw = true
            return
          }
          const box = boxRef.current
          const canvas = canvasRef.current
          if (!box || !canvas || !box.clientWidth) return
          drawing = true
          canvas.removeAttribute('data-rendered')
          try {
            await document.renderPage(1, canvas, {
              width: box.clientWidth,
              height: (box.clientWidth * 9) / 16,
            })
            if (active && !redraw) canvas.dataset.rendered = 'true'
          } catch {
            if (active) setFailed(true)
            redraw = false
          } finally {
            drawing = false
            if (active && redraw) {
              redraw = false
              void draw()
            }
          }
        }
        await draw()
        if (!active) return
        observer = new ResizeObserver(() => {
          void draw()
        })
        if (boxRef.current) observer.observe(boxRef.current)
      } catch {
        if (active) setFailed(true)
      }
    }
    void start()
    return () => {
      active = false
      observer?.disconnect()
      pdf?.destroy()
    }
  }, [deck.id])

  return (
    <section className={styles.preview} aria-label="Deck preview">
      {failed ? (
        <div className={`${styles.box} ${styles.fallback}`}>
          <p>Preview unavailable</p>
          <p>
            {deck.name} · {formatDeckSize(deck.sizeBytes)}
          </p>
        </div>
      ) : (
        <div className={styles.box} ref={boxRef}>
          <canvas ref={canvasRef} aria-label={`First slide of ${deck.name}`} />
        </div>
      )}
      <div className={styles.details}>
        <div>
          <strong>{deck.name}</strong>
          <small>{deck.instructorName}</small>
        </div>
        <ButtonLink
          href={`/present/${deck.id}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Present (opens in new tab)"
        >
          <Play size={16} aria-hidden /> Present
        </ButtonLink>
      </div>
    </section>
  )
}
