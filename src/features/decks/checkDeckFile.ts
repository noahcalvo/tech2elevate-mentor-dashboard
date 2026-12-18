import { MAX_DECK_BYTES, isWidescreen } from './rules'
import { loadPdf } from './pdf'

import type { PdfDocument } from './pdf'

const NOT_PDF = 'Choose a PDF file.'
const TOO_LARGE = 'This file is larger than 50 MB.'
const UNREADABLE =
  'This PDF could not be opened. Export it again and try again.'
const NOT_WIDESCREEN =
  'Every slide must be widescreen (16:9). Export the deck as a widescreen PDF.'

function readBytes(file: File) {
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as ArrayBuffer)
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(file)
  })
}

async function everyPageIsWidescreen(pdf: PdfDocument) {
  for (let page = 1; page <= pdf.numPages; page += 1) {
    const { width, height } = await pdf.pageSize(page)
    if (!isWidescreen(width, height)) return false
  }
  return true
}

/** Returns the first problem with the chosen file, or null when it is fine. */
export async function checkDeckFile(file: File): Promise<string | null> {
  if (file.type !== 'application/pdf' || !/\.pdf$/i.test(file.name)) {
    return NOT_PDF
  }
  if (file.size > MAX_DECK_BYTES) return TOO_LARGE

  let pdf: PdfDocument
  try {
    pdf = await loadPdf({ data: await readBytes(file) })
  } catch {
    return UNREADABLE
  }
  try {
    return (await everyPageIsWidescreen(pdf)) ? null : NOT_WIDESCREEN
  } catch {
    return UNREADABLE
  } finally {
    pdf.destroy()
  }
}
