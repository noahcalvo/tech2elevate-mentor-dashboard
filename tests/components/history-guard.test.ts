import { installHistoryGuard } from '../../src/components/historyGuard'

type Entry = { key: string; index: number }

/**
 * A small stand-in for the browser's Navigation API, which jsdom lacks. Like
 * Chromium, a traversal fires `navigate`, then (unless cancelled)
 * `currententrychange` and finally `popstate` on the window.
 */
class FakeNavigation extends EventTarget {
  entries: Entry[] = ['overview', 'students', 'student'].map((key, index) => ({
    key,
    index,
  }))
  currentEntry: Entry = this.entries[2]
  traverseTo = jest.fn((key: string) => {
    const index = this.entries.findIndex((entry) => entry.key === key)
    queueMicrotask(() => this.traverse(index))
    return { committed: Promise.resolve(), finished: Promise.resolve() }
  })

  traverse(index: number, { cancelable = true, sameDocument = true } = {}) {
    const navigate = Object.assign(new Event('navigate', { cancelable }), {
      navigationType: 'traverse',
      destination: { key: this.entries[index].key, sameDocument },
    })
    this.dispatchEvent(navigate)
    if (navigate.defaultPrevented || !sameDocument) return
    this.currentEntry = this.entries[index]
    this.dispatchEvent(
      Object.assign(new Event('currententrychange'), {
        navigationType: 'traverse',
      }),
    )
    window.dispatchEvent(new PopStateEvent('popstate', { state: null }))
  }

  push(key: string) {
    const navigate = Object.assign(
      new Event('navigate', { cancelable: true }),
      {
        navigationType: 'push',
        destination: { key, sameDocument: true },
      },
    )
    this.dispatchEvent(navigate)
    const entry = { key, index: this.currentEntry.index + 1 }
    this.entries = [...this.entries.slice(0, entry.index), entry]
    this.currentEntry = entry
    this.dispatchEvent(
      Object.assign(new Event('currententrychange'), {
        navigationType: 'push',
      }),
    )
  }
}

let navigation: FakeNavigation
let dirty: boolean
let answer: (allowed: boolean) => void
let confirm: jest.Mock<Promise<boolean>, []>
/** Listens after the guard, as the Next.js router does. */
let router: jest.Mock
let go: jest.SpyInstance
let uninstall: () => void

/** Let queued traversals and dialog answers settle. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))
const at = () => navigation.currentEntry.key

function install() {
  uninstall = installHistoryGuard(window, {
    isDirty: () => dirty,
    confirm,
  })
}

beforeEach(() => {
  navigation = new FakeNavigation()
  Object.defineProperty(window, 'navigation', {
    configurable: true,
    value: navigation,
  })
  dirty = false
  confirm = jest.fn(
    () =>
      new Promise<boolean>((resolve) => {
        answer = resolve
      }),
  )
  router = jest.fn()
  window.addEventListener('popstate', router)
  // Script traversals are asynchronous in browsers.
  go = jest.spyOn(window.history, 'go').mockImplementation((delta = 0) => {
    queueMicrotask(() =>
      navigation.traverse(navigation.currentEntry.index + delta),
    )
  })
  install()
})

afterEach(() => {
  uninstall()
  window.removeEventListener('popstate', router)
  Reflect.deleteProperty(window, 'navigation')
  jest.restoreAllMocks()
})

it('lets Back and Forward through when nothing is unsaved', async () => {
  navigation.traverse(1)
  navigation.traverse(2)
  await settle()
  expect(at()).toBe('student')
  expect(router).toHaveBeenCalledTimes(2)
  expect(confirm).not.toHaveBeenCalled()
})

it('cancels Back with unsaved changes and stays when the user chooses Stay', async () => {
  dirty = true
  navigation.traverse(1)
  expect(at()).toBe('student')
  expect(confirm).toHaveBeenCalledTimes(1)
  answer(false)
  await settle()
  expect(navigation.traverseTo).not.toHaveBeenCalled()
  expect(router).not.toHaveBeenCalled()
  expect(at()).toBe('student')
})

it('goes to the chosen entry, several steps away, after Discard', async () => {
  dirty = true
  navigation.traverse(0)
  answer(true)
  await settle()
  expect(navigation.traverseTo).toHaveBeenCalledWith('overview')
  expect(at()).toBe('overview')
  expect(router).toHaveBeenCalledTimes(1)
  expect(confirm).toHaveBeenCalledTimes(1)
})

it('guards Forward too', async () => {
  navigation.traverse(1)
  dirty = true
  navigation.traverse(2)
  expect(confirm).toHaveBeenCalledTimes(1)
  answer(true)
  await settle()
  expect(at()).toBe('student')
  expect(router).toHaveBeenCalledTimes(2)
})

it('steps back when the browser will not cancel, then asks', async () => {
  dirty = true
  navigation.traverse(1, { cancelable: false })
  expect(router).not.toHaveBeenCalled()
  expect(go).toHaveBeenLastCalledWith(1)
  await settle()
  expect(at()).toBe('student')
  // The step back is the guard's own and never reaches the router.
  expect(router).not.toHaveBeenCalled()
  expect(confirm).toHaveBeenCalledTimes(1)
  answer(false)
  await settle()
  expect(at()).toBe('student')
  expect(router).not.toHaveBeenCalled()
})

it('replays an uncancellable jump after Discard', async () => {
  dirty = true
  navigation.traverse(0, { cancelable: false })
  expect(go).toHaveBeenLastCalledWith(2)
  await settle()
  answer(true)
  await settle()
  expect(go).toHaveBeenLastCalledWith(-2)
  expect(at()).toBe('overview')
  expect(router).toHaveBeenCalledTimes(1)
  expect(confirm).toHaveBeenCalledTimes(1)
})

it('measures the fallback from the latest pushed entry', async () => {
  navigation.push('curriculum')
  dirty = true
  navigation.traverse(2, { cancelable: false })
  expect(go).toHaveBeenLastCalledWith(1)
  await settle()
  expect(at()).toBe('curriculum')
})

it('keeps the page while a dialog is already open', async () => {
  dirty = true
  confirm.mockResolvedValue(false)
  navigation.traverse(1)
  navigation.traverse(1, { cancelable: false })
  await settle()
  expect(at()).toBe('student')
  expect(router).not.toHaveBeenCalled()
})

it('leaves other documents to the browser prompt', async () => {
  dirty = true
  navigation.traverse(1, { sameDocument: false })
  await settle()
  expect(confirm).not.toHaveBeenCalled()
})

it('ignores pushes and replacements', () => {
  dirty = true
  navigation.push('curriculum')
  expect(confirm).not.toHaveBeenCalled()
  expect(at()).toBe('curriculum')
})

it('stops guarding once uninstalled', async () => {
  uninstall()
  dirty = true
  navigation.traverse(1)
  navigation.traverse(0, { cancelable: false })
  await settle()
  expect(confirm).not.toHaveBeenCalled()
  expect(router).toHaveBeenCalledTimes(2)
  install()
})

it('does nothing in browsers without the Navigation API', async () => {
  uninstall()
  Reflect.deleteProperty(window, 'navigation')
  install()
  dirty = true
  window.dispatchEvent(new PopStateEvent('popstate', { state: null }))
  await settle()
  expect(confirm).not.toHaveBeenCalled()
  expect(router).toHaveBeenCalledTimes(1)
})
