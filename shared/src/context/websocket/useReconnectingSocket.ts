import { useCallback, useEffect, useRef, useState } from 'react'
import { createReconnectingSocket, ReadyState } from './reconnectingSocket'
import type { ReconnectingSocket, ReconnectingSocketOptions } from './reconnectingSocket'

type Options = Omit<ReconnectingSocketOptions, 'url' | 'onReadyState'>

/**
 * Keeps a WebSocket to `url` open while `session` is set. Another session gets a connection of its
 * own. The callbacks may change on every render, the latest ones are called.
 */
export const useReconnectingSocket = (
  url: string,
  session: string | undefined,
  options: Options,
) => {
  const optionsRef = useRef(options)
  optionsRef.current = options

  const clientRef = useRef<ReconnectingSocket | null>(null)
  const [readyState, setReadyState] = useState<ReadyState>(
    session ? ReadyState.CONNECTING : ReadyState.UNINSTANTIATED,
  )

  useEffect(() => {
    if (!session) return

    setReadyState(ReadyState.CONNECTING)
    const client = createReconnectingSocket({
      url,
      getHello: () => optionsRef.current.getHello(),
      onOpen: () => optionsRef.current.onOpen(),
      onMessage: (message) => optionsRef.current.onMessage(message),
      shouldReconnect: () => optionsRef.current.shouldReconnect(),
      onReadyState: setReadyState,
    })
    clientRef.current = client

    const onVisible = () => {
      if (document.visibilityState === 'visible') client.wake()
    }
    window.addEventListener('online', client.wake)
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      window.removeEventListener('online', client.wake)
      document.removeEventListener('visibilitychange', onVisible)
      client.dispose()
    }
  }, [url, session])

  const send = useCallback((message: string) => clientRef.current?.send(message), [])
  const getWebSocket = useCallback(() => clientRef.current?.getWebSocket() ?? null, [])

  return { send, getWebSocket, readyState }
}
