/**
 * Browser-only PDF access. pdf.js is imported inside `loadPdf` so server
 * rendering and tests never load it.
 */

export type PdfDocument = {
  numPages: number
  pageSize(page: number): Promise<{ width: number; height: number }>
  /** Draws the page as large as fits in `box`, keeping its aspect ratio. */
  renderPage(
    page: number,
    canvas: HTMLCanvasElement,
    box: { width: number; height: number },
  ): Promise<void>
  destroy(): void
}

export type PdfSource = { data: ArrayBuffer } | { url: string }

export async function loadPdf(source: PdfSource): Promise<PdfDocument> {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
  ).toString()

  // pdf.js takes ownership of a buffer it is given, so hand it a copy.
  const task = pdfjs.getDocument(
    'data' in source
      ? { data: new Uint8Array(source.data.slice(0)) }
      : { url: source.url },
  )
  const document = await task.promise

  return {
    numPages: document.numPages,
    async pageSize(page) {
      const { width, height } = (await document.getPage(page)).getViewport({
        scale: 1,
      })
      return { width, height }
    },
    async renderPage(page, canvas, box) {
      const pdfPage = await document.getPage(page)
      const natural = pdfPage.getViewport({ scale: 1 })
      const scale = Math.min(
        box.width / natural.width,
        box.height / natural.height,
      )
      const ratio = window.devicePixelRatio || 1
      const viewport = pdfPage.getViewport({ scale: scale * ratio })

      canvas.width = Math.floor(viewport.width)
      canvas.height = Math.floor(viewport.height)
      canvas.style.width = `${Math.floor(natural.width * scale)}px`
      canvas.style.height = `${Math.floor(natural.height * scale)}px`
      await pdfPage.render({ canvas, viewport }).promise
    },
    destroy() {
      void task.destroy()
    },
  }
}
