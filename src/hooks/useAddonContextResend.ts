import { useEffect, useRef } from 'react'

const useAddonContextResend = (onMessageReceivedHandler: () => void) => {
  // the listener is added once: it answers with the context of now, not of the first render
  const handlerRef = useRef(onMessageReceivedHandler)
  handlerRef.current = onMessageReceivedHandler

  const handlePostMessage = (event: MessageEvent) => {
    if (event.data?.action === 'request_context') {
      handlerRef.current()
    }
  }

  useEffect(() => {
    window.addEventListener('message', handlePostMessage, false)
    return () => {
      window.removeEventListener('message', handlePostMessage, false)
    }
  }, [])
}

export default useAddonContextResend
