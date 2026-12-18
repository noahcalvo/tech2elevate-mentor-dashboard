'use client'

import { Upload } from 'lucide-react'
import { useId, useRef, useState } from 'react'

import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field } from '@/components/ui/Field'
import { InlineAlert } from '@/components/ui/InlineAlert'
import { Select } from '@/components/ui/Select'
import { TextInput } from '@/components/ui/TextInput'
import { useViewer } from '@/components/ViewerProvider'
import { lessons, weekNumber } from '@/features/curriculum/lessons'
import { checkDeckFile } from './checkDeckFile'
import { MAX_DECK_LABEL_LENGTH, deckLabel, deckNameFromFile } from './rules'
import { DECK_UPLOAD_FAILED, uploadDeck } from './upload'
import styles from './AddDeckDialog.module.css'

import type { FormEvent, RefObject } from 'react'
import type { Deck } from '@/server/storage/decks'

type AddDeckDialogProps = {
  lessonId: string
  isOpen: boolean
  onClose: () => void
  onUploaded: (deck: Deck) => void
  returnFocusRef?: RefObject<HTMLButtonElement | null>
}

export function AddDeckDialog({
  lessonId,
  isOpen,
  onClose,
  onUploaded,
  returnFocusRef,
}: AddDeckDialogProps) {
  const [isUploading, setIsUploading] = useState(false)

  if (!isOpen) return null

  // Keep the dialog open while uploading so a failure is never hidden.
  function close() {
    if (!isUploading) onClose()
  }

  return (
    <Dialog
      title="Add a slide deck"
      open
      onClose={close}
      returnFocusRef={returnFocusRef}
      className={styles.dialog}
    >
      <DeckForm
        lessonId={lessonId}
        isUploading={isUploading}
        setIsUploading={setIsUploading}
        onCancel={close}
        onUploaded={onUploaded}
      />
    </Dialog>
  )
}

type DeckFormProps = Pick<AddDeckDialogProps, 'lessonId' | 'onUploaded'> & {
  isUploading: boolean
  setIsUploading: (value: boolean) => void
  onCancel: () => void
}

function DeckForm({
  lessonId,
  isUploading,
  setIsUploading,
  onCancel,
  onUploaded,
}: DeckFormProps) {
  const id = useId()
  const { name } = useViewer()
  const fileInput = useRef<HTMLInputElement>(null)
  const [selectedWeek, setSelectedWeek] = useState(lessonId)
  const [typedInstructor, setTypedInstructor] = useState<string | null>(null)
  const [deckName, setDeckName] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [progress, setProgress] = useState(0)

  const instructorName = typedInstructor ?? name

  function chooseFile(chosen: File | undefined) {
    setFile(chosen ?? null)
    setError('')
    if (chosen) setDeckName(deckNameFromFile(chosen.name))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isUploading) return

    const instructor = deckLabel(instructorName)
    const name = deckLabel(deckName)
    if (!instructor) return setError('Enter the instructor name.')
    if (!file) return setError('Choose a PDF file.')
    if (!name) return setError('Enter the deck name.')

    setError('')
    setProgress(0)
    setIsUploading(true)
    try {
      const problem = await checkDeckFile(file)
      if (problem) return setError(problem)
      const deck = await uploadDeck(
        selectedWeek,
        file,
        { name, instructorName: instructor },
        setProgress,
      )
      onUploaded(deck)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : DECK_UPLOAD_FAILED)
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className={styles.form}>
      <p className={styles.hint}>
        PDF only, widescreen (16:9), up to 50 MB. Export from PowerPoint, Google
        Slides or Keynote.
      </p>
      <Field id={`${id}-week`} label="Week">
        <Select
          value={selectedWeek}
          onChange={(event) => setSelectedWeek(event.target.value)}
          disabled={isUploading}
        >
          {lessons.map((lesson) => (
            <option key={lesson.id} value={lesson.id}>
              Week {weekNumber(lesson.id)}: {lesson.title}
            </option>
          ))}
        </Select>
      </Field>
      <div
        className={styles.dropzone}
        role="group"
        aria-label="PDF drop zone"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault()
          if (!isUploading && event.dataTransfer.files[0]) {
            if (fileInput.current) fileInput.current.value = ''
            chooseFile(event.dataTransfer.files[0])
          }
        }}
      >
        <Upload size={24} aria-hidden />
        <p>Drop a PDF here or choose a file.</p>
        <Field id={`${id}-file`} label="PDF file">
          <input
            ref={fileInput}
            type="file"
            accept="application/pdf,.pdf"
            className={styles.file}
            disabled={isUploading}
            onChange={(event) => chooseFile(event.target.files?.[0])}
          />
        </Field>
        {file && <p className={styles.hint}>Selected: {file.name}</p>}
      </div>
      <Field id={`${id}-instructor`} label="Instructor name">
        <TextInput
          value={instructorName}
          maxLength={MAX_DECK_LABEL_LENGTH}
          autoComplete="off"
          onChange={(event) => setTypedInstructor(event.target.value)}
          disabled={isUploading}
          required
        />
      </Field>
      <Field id={`${id}-name`} label="Deck name">
        <TextInput
          value={deckName}
          maxLength={MAX_DECK_LABEL_LENGTH}
          autoComplete="off"
          onChange={(event) => setDeckName(event.target.value)}
          disabled={isUploading}
          required
        />
      </Field>
      {error && <InlineAlert tone="error">{error}</InlineAlert>}
      {isUploading && (
        <progress
          className={styles.progress}
          aria-label="Deck upload progress"
          value={progress}
          max={1}
        />
      )}
      <div className={styles.actions}>
        <Button variant="secondary" disabled={isUploading} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={isUploading}>
          {isUploading ? 'Uploading…' : 'Upload deck'}
        </Button>
      </div>
    </form>
  )
}
