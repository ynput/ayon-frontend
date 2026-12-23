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

const leavePage = async () => {
  doc.focused = false
  win.emit('blur')
  await advance(0)
}

test.beforeEach(() => {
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
  delete (globalThis as any).window
  delete (globalThis as any).document
})

const launch = (uri = 'ayon-test:x') => {
  const opened: string[] = []
  const results: string[] = []
  withFakeTimers(() =>
    openExternalLink(uri, { timeout: 1000, open: (link) => opened.push(link) }),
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

test('opened when the page loses focus, also when the focus comes back', async () => {
  const { results } = launch()
  await leavePage()
  doc.focused = true
  await advance(5000)
  expect(results).toEqual(['opened'])
  expect(listenerCount()).toBe(0)
  expect(timers.size).toBe(0)
})

test('opened when the page is hidden, not when it is shown', async () => {
  const { results } = launch()
  doc.emit('visibilitychange')
  await advance(0)
  expect(results).toEqual([])
  doc.visibilityState = 'hidden'
  doc.emit('visibilitychange')
  await advance(0)
  expect(results).toEqual(['opened'])
})

test('focus that moves into an iframe of the page is not opened', async () => {
  const { results } = launch()
  win.emit('blur') // the document keeps the focus
  await advance(1000)
  expect(results).toEqual(['unknown'])
})

test('a page without focus or already hidden says unknown', async () => {
  doc.focused = false
  doc.visibilityState = 'hidden'
  const { results } = launch()
  await advance(1000)
  expect(results).toEqual(['unknown'])
})

test('launches in quick succession each get their own result', async () => {
  const first = launch()
  await advance(600)
  const second = launch()
  await advance(400)
  expect([first.results, second.results]).toEqual([['unknown'], []])
  await leavePage()
  expect(second.results).toEqual(['opened'])
  expect(listenerCount()).toBe(0)
  expect(timers.size).toBe(0)
})

test('opens the link in a hidden frame per launch and removes the frames later', async () => {
  withFakeTimers(() => openExternalLink('ayon-test:a'))
  withFakeTimers(() => openExternalLink('ayon-test:b'))
  expect(doc.frames.map((frame) => [frame.src, frame.style.display])).toEqual([
    ['ayon-test:a', 'none'],
    ['ayon-test:b', 'none'],
  ])
  await advance(60_000)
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
