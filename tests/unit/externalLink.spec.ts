import { expect, test } from '@playwright/test'
import { onPageLeft, openExternalLink } from '../../shared/src/util/externalLink'

// A page that counts its listeners, and timers that run when the test says so.
class Target {
  listeners: [string, () => void][] = []
  addEventListener(type: string, listener: () => void) {
    this.listeners.push([type, listener])
  }
  removeEventListener(type: string, listener: () => void) {
    this.listeners = this.listeners.filter(([t, l]) => t !== type || l !== listener)
  }
  emit(type: string) {
    this.listeners.filter(([t]) => t === type).forEach(([, listener]) => withFakeTimers(listener))
  }
}

const realTimers = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout }
let win: Target
let doc: Target & { focused: boolean; visibilityState: string; frames: any[] }
let timers: Map<number, { at: number; run: () => void }>
let now: number
let nextId = 0

const fakeTimers = {
  setTimeout: (run: () => void, ms = 0) => {
    timers.set(++nextId, { at: now + ms, run })
    return nextId
  },
  clearTimeout: (id: number) => timers.delete(id),
}

// the test runner uses timers too, so they are only fake while the code under test runs
const withFakeTimers = <T>(run: () => T): T => {
  Object.assign(globalThis, fakeTimers)
  try {
    return run()
  } finally {
    Object.assign(globalThis, realTimers)
  }
}

const advance = async (ms: number) => {
  now += ms
  for (const [id, timer] of [...timers].sort(([, a], [, b]) => a.at - b.at)) {
    if (timer.at <= now && timers.delete(id)) withFakeTimers(timer.run)
  }
  await Promise.resolve()
}

const listenerCount = () => win.listeners.length + doc.listeners.length

const returnToPage = async () => {
  doc.focused = true
  win.emit('focus')
  await advance(0)
}

const leavePage = async () => {
  doc.focused = false
  win.emit('blur')
  await advance(0)
}

// Other specs in this worker may already have installed the API's browser globals.
const globals = globalThis as { window?: unknown; document?: unknown }
let previousWindow: unknown
let previousDocument: unknown
test.beforeEach(() => {
  previousWindow = globals.window
  previousDocument = globals.document
  win = new Target()
  timers = new Map()
  now = 0
  const frames: any[] = []
  doc = Object.assign(new Target(), {
    focused: true,
    visibilityState: 'visible',
    frames,
    hasFocus: () => doc.focused,
    createElement: () => {
      const frame = { style: {}, src: '', remove: () => frames.splice(frames.indexOf(frame), 1) }
      return frame
    },
    body: { appendChild: (frame: any) => frames.push(frame) },
  })
  Object.assign(globalThis, {
    window: win,
    document: doc,
  })
})

test.afterEach(() => {
  if (previousWindow === undefined) delete globals.window
  else globals.window = previousWindow
  if (previousDocument === undefined) delete globals.document
  else globals.document = previousDocument
})

const launch = (uri = 'ayon-test:x') => {
  const opened: string[] = []
  const results: string[] = []
  withFakeTimers(() =>
    openExternalLink(uri, { wait: 1000, awayLimit: 60_000, open: (link) => opened.push(link) }),
  ).then((result) => results.push(result))
  return { opened, results }
}

test('unknown when nothing happens in time, and nothing is left behind', async () => {
  const { opened, results } = launch()
  expect(opened).toEqual(['ayon-test:x'])
  await advance(999)
  expect(results).toEqual([])
  await advance(1)
  expect(results).toEqual(['unknown'])
  expect(listenerCount()).toBe(0)
  expect(timers.size).toBe(0)
})

test('waits again in full when the focus comes back, e.g. from a permission prompt', async () => {
  const { results } = launch()
  await advance(900)
  await leavePage()
  await advance(5000)
  expect(results).toEqual([])
  await returnToPage()
  await advance(999)
  expect(results).toEqual([])
  await advance(1)
  expect(results).toEqual(['unknown'])
  expect(listenerCount()).toBe(0)
  expect(timers.size).toBe(0)
})

test('opened when the focus stays away or the page stays hidden', async () => {
  const blurred = launch()
  await leavePage()
  await advance(60_000)
  expect(blurred.results).toEqual(['opened'])

  doc.focused = true
  const hidden = launch()
  doc.visibilityState = 'hidden'
  doc.emit('visibilitychange')
  await advance(60_000)
  expect(hidden.results).toEqual(['opened'])
  expect(listenerCount()).toBe(0)
  expect(timers.size).toBe(0)
})

test('focus that moves into an iframe of the page is not opened', async () => {
  const { results } = launch()
  win.emit('blur') // the document keeps the focus
  await advance(1000)
  expect(results).toEqual(['unknown'])
})

test('a page without focus opens the link at once, and waits from when it gets the focus', async () => {
  doc.focused = false
  const { opened, results } = launch()
  expect(opened).toEqual(['ayon-test:x'])
  await advance(5000)
  expect(results).toEqual([])
  await returnToPage()
  await advance(1000)
  expect(results).toEqual(['unknown'])
})

test('a page in the background opens the link when it is shown', async () => {
  doc.visibilityState = 'hidden'
  const { opened } = launch()
  await advance(5000)
  expect(opened).toEqual([])
  doc.visibilityState = 'visible'
  doc.emit('visibilitychange')
  doc.emit('visibilitychange')
  expect(opened).toEqual(['ayon-test:x'])
})

test('launches in quick succession each get their own result', async () => {
  const first = launch()
  await advance(600)
  const second = launch()
  await advance(400)
  expect([first.results, second.results]).toEqual([['unknown'], []])
  await advance(600)
  expect(second.results).toEqual(['unknown'])
  expect(listenerCount()).toBe(0)
  expect(timers.size).toBe(0)
})

test('navigates in Chrome and Edge, where a frame can be blocked', () => {
  const location = { href: 'http://ayon/' }
  Object.assign(win, { chrome: {}, location })
  withFakeTimers(() => openExternalLink('ayon-test:a'))
  expect(location.href).toBe('ayon-test:a')
  expect(doc.frames).toEqual([])
})

test('opens the link in a hidden frame per launch in other browsers, and removes the frames later', async () => {
  withFakeTimers(() => openExternalLink('ayon-test:a'))
  withFakeTimers(() => openExternalLink('ayon-test:b'))
  expect(doc.frames.map((frame) => [frame.src, frame.style.display])).toEqual([
    ['ayon-test:a', 'none'],
    ['ayon-test:b', 'none'],
  ])
  await advance(10_000)
  await advance(50_000)
  expect(doc.frames).toEqual([])
  expect(listenerCount()).toBe(0)
  expect(timers.size).toBe(0)
})

test('no call after the listening stopped', async () => {
  let calls = 0
  const stop = onPageLeft(() => calls++)
  doc.focused = false
  win.emit('blur')
  withFakeTimers(stop)
  await advance(10)
  expect(calls).toBe(0)
  expect(listenerCount()).toBe(0)
})
