import { expect, test } from '@playwright/test'
import {
  CONNECT_TIMEOUT,
  createReconnectingSocket,
  MAX_RETRY_DELAY,
  PROBE_GRACE,
  PROBE_TIMEOUT,
  ReadyState,
  RETRY_DELAY,
  SILENCE_LIMIT,
} from '../../shared/src/context/websocket/reconnectingSocket'

class FakeSocket {
  readyState = 0
  sent: string[] = []
  onopen: (() => void) | null = null
  onmessage: ((message: { data: string }) => void) | null = null
  onclose: (() => void) | null = null

  send(message: string) {
    if (this.readyState !== 1) throw new Error('sent on a socket that is not open')
    this.sent.push(message)
  }
  close() {
    this.readyState = 3
  }
  // the server's side
  open() {
    this.readyState = 1
    this.onopen?.()
  }
  receive(data = 'heartbeat') {
    this.onmessage?.({ data })
  }
  drop() {
    this.readyState = 3
    this.onclose?.()
  }
}

const setup = () => {
  let now = 0
  let lastId = 0
  const timers = new Map<number, { at: number; fn: () => void }>()
  const sockets: FakeSocket[] = []
  const messages: string[] = []
  const states: number[] = []
  const page = { hello: 'hello', loggedIn: true, opened: 0 }

  const start = () =>
    createReconnectingSocket(
      {
        url: 'ws://ayon/ws',
        getHello: () => page.hello,
        onOpen: () => page.opened++,
        onMessage: ({ data }) => messages.push(data),
        onReadyState: (state) => states.push(state),
        shouldReconnect: () => page.loggedIn,
      },
      {
        createSocket: () => {
          sockets.push(new FakeSocket())
          return sockets[sockets.length - 1] as unknown as WebSocket
        },
        setTimeout: (fn, ms) => {
          timers.set(++lastId, { at: now + ms, fn })
          return lastId
        },
        clearTimeout: (id) => timers.delete(id),
        now: () => now,
        random: () => 0,
      },
    )

  const advance = (ms: number) => {
    const end = now + ms
    for (;;) {
      const next = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]
      if (!next) break
      timers.delete(next[0])
      now = Math.max(now, next[1].at)
      next[1].fn()
    }
    now = end
  }
  // time passes without any timer running, like in a sleeping computer
  const sleep = (ms: number) => {
    now += ms
  }
  const live = () => sockets.filter((socket) => socket.readyState < 2)
  const last = () => sockets[sockets.length - 1]

  return { start, advance, sleep, sockets, messages, states, page, timers, live, last }
}

const connected = () => {
  const t = setup()
  const client = t.start()
  t.advance(0)
  t.last().open()
  t.last().receive()
  t.messages.length = 0
  return { ...t, client }
}

test('says hello once per connection, with the state of that moment', () => {
  const t = setup()
  const client = t.start()
  t.advance(0)
  client.send('sent while connecting')
  t.page.hello = 'hello, later'
  t.last().open()
  t.last().receive('first')

  expect(t.last().sent).toEqual(['hello, later'])
  expect(t.messages).toEqual(['first'])
  expect(t.page.opened).toBe(1)

  t.last().drop()
  client.send('sent while disconnected')
  t.page.hello = 'hello again'
  t.advance(RETRY_DELAY)
  t.last().open()
  client.send('sent while open')

  expect(t.last().sent).toEqual(['hello again', 'sent while open'])
  expect(t.sockets).toHaveLength(2)
  expect(t.states).toEqual([
    ReadyState.OPEN,
    ReadyState.CLOSED,
    ReadyState.CONNECTING,
    ReadyState.OPEN,
  ])
})

test('a client disposed right away, as in StrictMode, opens no connection', () => {
  const t = setup()
  t.start().dispose()
  t.start()
  t.advance(0)
  expect(t.sockets).toHaveLength(1)
})

test('retries slower and slower but never stops, and starts over once the server talks', () => {
  const { sockets, last, advance, page } = connected()

  // how long until the next connection
  const nextRetry = () => {
    const count = sockets.length
    let waited = 0
    while (sockets.length === count && waited < 60_000) {
      advance(100)
      waited += 100
    }
    return waited
  }

  last().drop()
  const delays = Array.from({ length: 50 }, () => {
    const delay = nextRetry()
    last().drop()
    return delay
  })
  expect(delays.slice(0, 5)).toEqual([1000, 2000, 4000, MAX_RETRY_DELAY, MAX_RETRY_DELAY])
  expect(delays[49]).toBe(MAX_RETRY_DELAY)

  // the server accepts the connection and closes it, e.g. for a token that expired
  nextRetry()
  last().open()
  last().drop()
  expect(nextRetry()).toBe(MAX_RETRY_DELAY)

  last().open()
  last().receive()
  last().drop()
  expect(nextRetry()).toBe(RETRY_DELAY)
  expect(page.opened).toBe(3)
})

test('gives up a connection attempt that hangs', () => {
  const t = setup()
  t.start()
  t.advance(0)
  t.advance(CONNECT_TIMEOUT + RETRY_DELAY)
  expect(t.sockets).toHaveLength(2)
  expect(t.live()).toEqual([t.last()])
})

test('reconnects at once when it is woken, with a single connection', () => {
  const { client, sockets, live, last, advance } = connected()
  client.wake()
  expect(sockets).toHaveLength(1)

  for (let i = 0; i < 5; i++) {
    last().drop()
    advance(MAX_RETRY_DELAY)
  }
  last().drop()
  const count = sockets.length
  client.wake()
  client.wake()
  expect(sockets).toHaveLength(count + 1)
  last().open()
  last().receive()
  advance(MAX_RETRY_DELAY)
  expect(sockets).toHaveLength(count + 1)
  expect(live()).toHaveLength(1)
})

test('stays disconnected while there is no login', () => {
  const { client, sockets, last, advance, page } = connected()
  page.loggedIn = false
  last().drop()
  advance(60_000)
  client.wake()
  expect(sockets).toHaveLength(1)

  page.loggedIn = true
  client.wake()
  expect(sockets).toHaveLength(2)
})

test('replaces a connection that is dead without a close, and loses nothing', () => {
  const { sockets, last, advance, live, messages, page } = connected()
  const dead = sockets[0]
  advance(SILENCE_LIMIT + 10_000)
  expect(sockets).toHaveLength(2)

  last().open()
  last().receive('one')
  advance(PROBE_GRACE / 2)
  last().receive('two')
  expect(messages).toEqual([])
  advance(PROBE_GRACE / 2)
  last().receive('three')
  // what the dead connection still delivers was already heard
  dead.receive('one')

  expect(messages).toEqual(['one', 'two', 'three'])
  expect(page.opened).toBe(2)
  expect(last().sent).toEqual(['hello'])
  expect(live()).toEqual([last()])

  last().drop()
  advance(RETRY_DELAY)
  expect(sockets).toHaveLength(3)
})

test('keeps a connection that only looked silent because the computer slept', () => {
  const { sockets, last, advance, sleep, live, messages, page, client } = connected()
  sleep(8 * 60 * 60_000)
  client.wake()
  expect(sockets).toHaveLength(2)
  last().open()
  // both get the same message
  last().receive('update')
  sockets[0].receive('update')
  advance(PROBE_TIMEOUT)

  expect(messages).toEqual(['update'])
  expect(page.opened).toBe(1)
  expect(live()).toEqual([sockets[0]])
})

test('a server too busy to talk to it gets one connection at a time, checked less often', () => {
  const { sockets, last, advance, live } = connected()
  for (let i = 0; i < 360; i++) {
    advance(10_000)
    if (last().readyState === 0) last().open()
    expect(live().length).toBeLessThanOrEqual(2)
  }
  // an hour of silence
  expect(sockets.length).toBeLessThan(35)
})

test('a dead connection to a server that is mostly silent is replaced after one check', () => {
  const { sockets, last, advance, live, messages, page } = connected()
  advance(SILENCE_LIMIT + 10_000)
  last().open()
  advance(PROBE_TIMEOUT)
  expect(live()).toEqual([sockets[1]])
  expect(page.opened).toBe(2)
  last().receive('update')
  expect(messages).toEqual(['update'])
})

test('a network that is gone without a trace is noticed, and retried until it is back', () => {
  const { sockets, advance, states, last } = connected()
  // the check never opens
  advance(SILENCE_LIMIT + 10_000 + PROBE_TIMEOUT)
  expect(states).toContain(ReadyState.CLOSED)
  // an hour later
  advance(60 * 60_000)
  const count = sockets.length
  advance(CONNECT_TIMEOUT + MAX_RETRY_DELAY)
  expect(sockets.length).toBeGreaterThan(count)
  last().open()
  expect(states[states.length - 1]).toBe(ReadyState.OPEN)
})

test('one refused check changes nothing, a second in a row means the connection is lost', () => {
  const { sockets, last, advance, states, live } = connected()
  advance(SILENCE_LIMIT + 10_000)
  last().drop()
  expect(live()).toEqual([sockets[0]])
  sockets[0].receive()
  advance(SILENCE_LIMIT + 10_000)
  last().drop()
  expect(live()).toEqual([sockets[0]])

  advance(SILENCE_LIMIT + 10_000)
  last().drop()
  expect(states[states.length - 1]).toBe(ReadyState.CLOSED)
  expect(live()).toHaveLength(0)
  const count = sockets.length
  advance(RETRY_DELAY)
  expect(sockets).toHaveLength(count + 1)
})

test('a subscription change during a check reaches both connections', () => {
  const { client, sockets, advance, last } = connected()
  advance(SILENCE_LIMIT + 10_000)
  last().open()
  client.send('other topics')
  expect(sockets[0].sent).toEqual(['hello', 'other topics'])
  expect(last().sent).toEqual(['hello', 'other topics'])
})

test('dispose closes everything and leaves nothing running', () => {
  const { client, sockets, advance, live, timers, messages } = connected()
  advance(SILENCE_LIMIT + 10_000)
  expect(live()).toHaveLength(2)
  client.dispose()
  expect(live()).toHaveLength(0)
  expect(timers.size).toBe(0)
  sockets[0].receive('late')
  advance(60_000)
  expect(messages).toEqual([])
  expect(sockets).toHaveLength(2)

  // also while it waits for a retry
  const other = connected()
  other.last().drop()
  other.client.dispose()
  expect(other.timers.size).toBe(0)
})
