// A WebSocket that keeps itself connected. No React and no page globals beyond `browserEnv`, so the
// unit tests can drive it with a fake socket and fake time.

export const ReadyState = {
  UNINSTANTIATED: -1,
  CONNECTING: 0,
  OPEN: 1,
  CLOSING: 2,
  CLOSED: 3,
} as const
export type ReadyState = (typeof ReadyState)[keyof typeof ReadyState]

/** The wait before a retry doubles from the first to the second, less up to half at random. */
export const RETRY_DELAY = 1_000
export const MAX_RETRY_DELAY = 5_000
/** A connection attempt that hangs this long is given up and retried. */
export const CONNECT_TIMEOUT = 20_000

/**
 * The server sends a heartbeat about every 6 seconds, but only while it has nothing else to send to
 * anyone. A busy server can be silent to one client for a long time, so silence alone doesn't prove
 * that a connection is dead. After this much silence a second connection is opened to compare with.
 */
export const SILENCE_LIMIT = 30_000
export const MAX_SILENCE_LIMIT = 2 * 60_000
/** How long the second connection may take to open and hear something. */
export const PROBE_TIMEOUT = 20_000
/** Once it did hear something, how long the first one has to hear something as well. */
export const PROBE_GRACE = 10_000
const WATCH_INTERVAL = 10_000

export type SocketEnv = {
  createSocket: (url: string) => WebSocket
  setTimeout: (fn: () => void, ms: number) => any
  clearTimeout: (id: any) => void
  now: () => number
  random: () => number
}

const browserEnv: SocketEnv = {
  createSocket: (url) => new WebSocket(url),
  setTimeout: (fn, ms) => window.setTimeout(fn, ms),
  clearTimeout: (id) => window.clearTimeout(id),
  now: () => Date.now(),
  random: () => Math.random(),
}

export type ReconnectingSocketOptions = {
  url: string
  /** The first message on every connection: who we are and what we subscribe to, as of now. */
  getHello: () => string
  /** A new connection is in use, its hello is sent. Messages may have been missed before it. */
  onOpen: () => void
  onMessage: (message: MessageEvent) => void
  onReadyState: (state: ReadyState) => void
  /** Asked when the connection is lost. After a no, only `wake` asks again. */
  shouldReconnect: () => boolean
}

export type ReconnectingSocket = ReturnType<typeof createReconnectingSocket>

export const createReconnectingSocket = (
  options: ReconnectingSocketOptions,
  env: SocketEnv = browserEnv,
) => {
  let socket: WebSocket | null = null
  let readyState: ReadyState = ReadyState.CONNECTING
  let retries = 0
  // the pending retry, or the limit on the attempt that is running
  let connectTimer: any
  let watchTimer: any
  let lastHeard = 0
  // since when this connection has had no silence of SILENCE_LIMIT
  let steadySince = 0
  let silenceLimit = SILENCE_LIMIT
  let refusedProbes = 0
  let probe: { socket: WebSocket; held: MessageEvent[]; timer: any; use: () => void } | null = null

  const setReadyState = (state: ReadyState) => {
    if (state === readyState) return
    readyState = state
    options.onReadyState(state)
  }

  // closes a socket for good: nothing it still does is noticed
  const discard = (ws: WebSocket | null) => {
    if (!ws) return
    ws.onopen = ws.onmessage = ws.onclose = null
    ws.close()
  }

  const stopProbe = () => {
    if (!probe) return
    env.clearTimeout(probe.timer)
    discard(probe.socket)
    probe = null
  }

  const connect = () => {
    env.clearTimeout(connectTimer)
    const ws = env.createSocket(options.url)
    socket = ws
    setReadyState(ReadyState.CONNECTING)
    connectTimer = env.setTimeout(lost, CONNECT_TIMEOUT)
    ws.onopen = () => {
      env.clearTimeout(connectTimer)
      ws.send(options.getHello())
      adopt(ws)
    }
    ws.onclose = lost
  }

  const lost = () => {
    // the check has a working connection already
    if (probe?.socket.readyState === ReadyState.OPEN) return probe.use()
    // only the check heard these, and the next connection won't get them again
    const held = probe?.held ?? []
    env.clearTimeout(connectTimer)
    env.clearTimeout(watchTimer)
    stopProbe()
    discard(socket)
    setReadyState(ReadyState.CLOSED)
    if (options.shouldReconnect()) {
      const delay = Math.min(RETRY_DELAY * 2 ** retries, MAX_RETRY_DELAY)
      retries++
      connectTimer = env.setTimeout(connect, delay * (1 - env.random() / 2))
    }
    held.forEach(options.onMessage)
  }

  const allowMoreSilence = () => {
    silenceLimit = Math.min(silenceLimit * 2, MAX_SILENCE_LIMIT)
  }

  const heard = (message: MessageEvent) => {
    const now = env.now()
    // it was only quiet, not dead
    if (probe) allowMoreSilence()
    // A message now and then doesn't mean that the heartbeats are back: with the short limit again,
    // a quiet client would be checked, and replaced, after every message.
    if (now - lastHeard >= SILENCE_LIMIT) steadySince = now
    else if (now - steadySince >= MAX_SILENCE_LIMIT) silenceLimit = SILENCE_LIMIT
    lastHeard = now
    refusedProbes = 0
    // not on open: the server accepts a client before it checks (and maybe rejects) its token
    retries = 0
    stopProbe()
    options.onMessage(message)
  }

  // an open socket becomes the one in use
  const adopt = (ws: WebSocket) => {
    socket = ws
    ws.onmessage = heard
    ws.onclose = lost
    lastHeard = steadySince = env.now()
    refusedProbes = 0
    env.clearTimeout(watchTimer)
    watchTimer = env.setTimeout(watch, WATCH_INTERVAL)
    setReadyState(ReadyState.OPEN)
    options.onOpen()
  }

  const watch = () => {
    checkSilence()
    watchTimer = env.setTimeout(watch, WATCH_INTERVAL)
  }

  // Timers run late in a hidden or sleeping tab, so it may only look silent. The connection stays when
  // it hears something as well while the probe runs.
  const checkSilence = () => {
    if (readyState !== ReadyState.OPEN || probe) return
    if (env.now() - lastHeard < silenceLimit) return

    const ws = env.createSocket(options.url)
    // the probe becomes the connection in use, with what it heard in the meantime
    const useProbe = () => {
      env.clearTimeout(current.timer)
      probe = null
      discard(socket)
      adopt(ws)
      current.held.forEach(heard)
    }
    const current = {
      socket: ws,
      held: [] as MessageEvent[],
      use: useProbe,
      timer: env.setTimeout(() => {
        // the server can't be reached
        if (ws.readyState !== ReadyState.OPEN) return lost()
        // both silent: a busy server, or the first one is dead. Only the probe is known to work.
        allowMoreSilence()
        useProbe()
      }, PROBE_TIMEOUT),
    }
    probe = current
    ws.onopen = () => ws.send(options.getHello())
    ws.onmessage = (message) => {
      if (current.held.push(message) > 1) return
      env.clearTimeout(current.timer)
      // the server talks to the probe only
      current.timer = env.setTimeout(useProbe, PROBE_GRACE)
    }
    // Refused once can be a passing problem of the probe's own, twice in a row isn't. One that heard
    // something the first connection didn't leaves no connection to trust.
    ws.onclose = () => {
      if (current.held.length || ++refusedProbes > 1) return lost()
      stopProbe()
      lastHeard = steadySince = env.now()
    }
  }

  // later, so that StrictMode's immediate dispose leaves no socket behind
  connectTimer = env.setTimeout(connect, 0)

  return {
    getWebSocket: () => socket,
    /**
     * Sends if connected, else drops the message: the hello of the next connection carries the
     * current state, and an older auth message must not follow it.
     */
    send: (message: string) => {
      for (const ws of [socket, probe?.socket]) {
        if (ws?.readyState === ReadyState.OPEN) ws.send(message)
      }
    },
    /** The network is back or the user looks at the tab: don't wait for the next retry or check. */
    wake: () => {
      if (readyState === ReadyState.OPEN) return checkSilence()
      if (readyState !== ReadyState.CLOSED || !options.shouldReconnect()) return
      retries = 0
      connect()
    },
    dispose: () => {
      env.clearTimeout(connectTimer)
      env.clearTimeout(watchTimer)
      stopProbe()
      discard(socket)
      setReadyState(ReadyState.CLOSED)
    },
  }
}
