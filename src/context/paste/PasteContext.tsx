import { useState, useCallback } from 'react'
import type { ReactNode } from 'react'
import { lazyComponent } from '@shared/util'
import { PasteContext } from './PasteContextInstance'

// asked for only when the browser doesn't let us read the clipboard
const PasteModal = lazyComponent(() => import('./PasteModal').then((m) => m.default))

const PasteProvider = ({ children }: { children: ReactNode }) => {
  const [isModalOpen, setModalOpen] = useState(false)
  const [resolvePaste, setResolvePaste] = useState<((value: string | null) => void) | null>(null)

  const requestPaste = useCallback((): Promise<string | null> => {
    // Immediately return a promise
    return new Promise<string | null>((resolve) => {
      if (navigator.clipboard && navigator.clipboard.readText) {
        navigator.clipboard
          .readText()
          .then(resolve)
          .catch(() => {
            // If clipboard access fails, open modal for manual input
            setModalOpen(true)
            // Save the resolve function to use later when modal is submitted
            setResolvePaste(() => resolve)
          })
      } else {
        // Clipboard API not supported, open modal for manual input
        setModalOpen(true)
        // Save the resolve function to use later when modal is submitted
        setResolvePaste(() => resolve)
      }
    })
  }, [])

  const closeModal = useCallback(
    (pastedData: string | null) => {
      console.log('pastedData', pastedData)
      if (resolvePaste) resolvePaste(pastedData)
      setModalOpen(false)
    },
    [resolvePaste],
  )

  return (
    <PasteContext.Provider value={{ requestPaste, closeModal, isModalOpen }}>
      {children}
      {isModalOpen && <PasteModal />}
    </PasteContext.Provider>
  )
}

export { PasteProvider }
