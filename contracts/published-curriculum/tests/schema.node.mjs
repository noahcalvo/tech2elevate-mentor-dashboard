// Node's test runner keeps this contract suite separate from the dashboard's Jest suite.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

import Ajv2020 from 'ajv/dist/2020.js'

const schemaUrl = new URL(
  '../published-curriculum.schema.json',
  import.meta.url,
)

function compileSchema() {
  assert.ok(existsSync(schemaUrl), 'published curriculum schema must exist')
  const schema = JSON.parse(readFileSync(schemaUrl, 'utf8'))
  return new Ajv2020({ allErrors: true }).compile(schema)
}

function loadExample(name) {
  const url = new URL(`../examples/${name}.json`, import.meta.url)
  assert.ok(existsSync(url), `example ${name} must exist`)
  return JSON.parse(readFileSync(url, 'utf8'))
}

function mainLesson() {
  return {
    id: 'main-basics',
    kind: 'main',
    title: 'Build a page',
    summary: 'Learn the basics of a page.',
    learningGoals: ['Identify page elements'],
    bodyMarkdown: '## Start\n\nCreate a simple page.',
    deliverables: [
      { id: 'main-basics-page', description: 'Create a page.', required: true },
    ],
    sourceUrl: 'https://example.test/lesson',
    difficulty: 'Beginner',
    sideLessons: [],
  }
}

function sideLesson() {
  return {
    ...mainLesson(),
    id: 'side-animation',
    kind: 'side',
    title: 'Animate an element',
    deliverables: [
      {
        id: 'side-animation-result',
        description: 'Animate an element.',
        required: true,
      },
    ],
  }
}

test('accepts side-lessons nested within their parent lesson', () => {
  const validate = compileSchema()
  const child = sideLesson()
  const main = { ...mainLesson(), sideLessons: [child] }
  assert.equal(
    validate({ schemaVersion: 1, mainLessons: [main] }),
    true,
    JSON.stringify(validate.errors),
  )
})

test('rejects the legacy flat catalog and parent metadata', () => {
  const validate = compileSchema()
  const legacy = {
    schemaVersion: 1,
    mainLessons: [],
    sideLessons: [sideLesson()],
  }
  const child = { ...sideLesson(), parent: { id: 'main-basics', order: 0 } }
  const nested = {
    schemaVersion: 1,
    mainLessons: [{ ...mainLesson(), sideLessons: [child] }],
  }
  assert.equal(validate(legacy), false)
  assert.equal(validate(nested), false)
})

test('accepts an empty published catalog', () => {
  const validate = compileSchema()
  assert.equal(
    validate({ schemaVersion: 1, mainLessons: [] }),
    true,
    JSON.stringify(validate.errors),
  )
})

test('rejects a catalog without its version or main lessons', () => {
  const validate = compileSchema()
  assert.equal(validate({ mainLessons: [] }), false)
  assert.equal(validate({ schemaVersion: 1 }), false)
})

test('accepts a side-lesson nested under another side-lesson', () => {
  const validate = compileSchema()
  const styling = {
    ...sideLesson(),
    id: 'side-styling',
    deliverables: [
      {
        id: 'side-styling-style',
        description: 'Apply a style.',
        required: true,
      },
    ],
    sideLessons: [sideLesson()],
  }
  const catalog = {
    schemaVersion: 1,
    mainLessons: [{ ...mainLesson(), sideLessons: [styling] }],
  }
  assert.equal(validate(catalog), true, JSON.stringify(validate.errors))
})

test('requires a published lesson to have its public fields', () => {
  const validate = compileSchema()
  const lesson = mainLesson()
  delete lesson.bodyMarkdown
  assert.equal(validate({ schemaVersion: 1, mainLessons: [lesson] }), false)
})

test('requires a mentor-checkable deliverable in each published lesson', () => {
  const validate = compileSchema()
  const optionalOnly = [
    { id: 'optional-item', description: 'Try an extra step.', required: false },
  ]
  for (const deliverables of [[], optionalOnly]) {
    const invalidMain = { ...mainLesson(), deliverables }
    const invalidChild = { ...sideLesson(), deliverables }
    for (const main of [
      invalidMain,
      { ...mainLesson(), sideLessons: [invalidChild] },
    ]) {
      const catalog = { schemaVersion: 1, mainLessons: [main] }
      assert.equal(validate(catalog), false)
    }
  }
  const mixed = {
    ...mainLesson(),
    deliverables: [...mainLesson().deliverables, ...optionalOnly],
  }
  assert.equal(
    validate({ schemaVersion: 1, mainLessons: [mixed] }),
    true,
    JSON.stringify(validate.errors),
  )
})

test('accepts public lesson notes but not internal notes', () => {
  const validate = compileSchema()
  const publicLesson = { ...mainLesson(), publicNotesMarkdown: 'A **tip**.' }
  const catalog = {
    schemaVersion: 1,
    mainLessons: [publicLesson],
  }
  assert.equal(validate(catalog), true, JSON.stringify(validate.errors))
  const privateLesson = {
    ...publicLesson,
    internalNotesMarkdown: 'Mentor only',
  }
  assert.equal(
    validate({
      schemaVersion: 1,
      mainLessons: [privateLesson],
    }),
    false,
  )
})

test('requires a side-lesson array on every lesson', () => {
  const validate = compileSchema()
  const missingRootChildren = mainLesson()
  delete missingRootChildren.sideLessons
  assert.equal(
    validate({ schemaVersion: 1, mainLessons: [missingRootChildren] }),
    false,
  )
  const missingChildren = sideLesson()
  delete missingChildren.sideLessons
  for (const child of [
    missingChildren,
    { ...sideLesson(), sideLessons: null },
  ]) {
    assert.equal(
      validate({
        schemaVersion: 1,
        mainLessons: [{ ...mainLesson(), sideLessons: [child] }],
      }),
      false,
    )
  }
})

test('rejects main lessons and private data nested as side-lessons', () => {
  const validate = compileSchema()
  const privateChild = { ...sideLesson(), internalNotesMarkdown: 'Mentor only' }
  for (const child of [mainLesson(), privateChild]) {
    assert.equal(
      validate({
        schemaVersion: 1,
        mainLessons: [{ ...mainLesson(), sideLessons: [child] }],
      }),
      false,
    )
  }
})

test('validates public fields and deliverables at deeper nesting levels', () => {
  const validate = compileSchema()
  const grandchild = { ...sideLesson(), id: 'side-detail', deliverables: [] }
  const child = { ...sideLesson(), sideLessons: [grandchild] }
  const main = { ...mainLesson(), sideLessons: [child] }
  assert.equal(validate({ schemaVersion: 1, mainLessons: [main] }), false)
  grandchild.deliverables = [
    { id: 'detail-required', description: 'Complete detail.', required: true },
  ]
  grandchild.studentName = 'Not public'
  assert.equal(validate({ schemaVersion: 1, mainLessons: [main] }), false)
  delete grandchild.studentName
  assert.equal(
    validate({ schemaVersion: 1, mainLessons: [main] }),
    true,
    JSON.stringify(validate.errors),
  )
})

test('rejects draft metadata and private or unexpected fields in a public lesson', () => {
  const validate = compileSchema()
  const draftLesson = { ...mainLesson(), status: 'draft' }
  const privateLesson = { ...mainLesson(), studentName: 'Not public' }
  const privateDeliverable = {
    ...mainLesson(),
    deliverables: [
      {
        id: 'public-item',
        description: 'Public description',
        required: true,
        mentorNote: 'Not public',
      },
    ],
  }
  for (const lesson of [draftLesson, privateLesson, privateDeliverable]) {
    assert.equal(validate({ schemaVersion: 1, mainLessons: [lesson] }), false)
  }
})

test('rejects unexpected root fields', () => {
  const validate = compileSchema()
  assert.equal(
    validate({
      schemaVersion: 1,
      mainLessons: [],
      students: [],
    }),
    false,
  )
})

test('rejects unsupported kinds, versions, and unsafe source-link schemes', () => {
  const validate = compileSchema()
  const wrongKind = { ...mainLesson(), kind: 'side' }
  const unsafeSource = { ...mainLesson(), sourceUrl: 'javascript:alert(1)' }
  assert.equal(validate({ schemaVersion: 2, mainLessons: [] }), false)
  for (const lesson of [wrongKind, unsafeSource]) {
    assert.equal(validate({ schemaVersion: 1, mainLessons: [lesson] }), false)
  }
})

test('the published examples conform to the structural schema', () => {
  const validate = compileSchema()
  for (const name of ['empty', 'catalog']) {
    const example = loadExample(name)
    assert.equal(validate(example), true, JSON.stringify(validate.errors))
  }
})

test('the example illustrates ordered main lessons and nested side-lessons', () => {
  const example = loadExample('catalog')
  assert.deepEqual(
    example.mainLessons.map((lesson) => lesson.id),
    ['main-basics', 'main-styles'],
  )
  const [basics] = example.mainLessons
  assert.deepEqual(
    basics.sideLessons.map((lesson) => lesson.id),
    ['side-design', 'side-accessibility'],
  )
  assert.deepEqual(
    basics.sideLessons[0].sideLessons.map((lesson) => lesson.id),
    ['side-components'],
  )
})
