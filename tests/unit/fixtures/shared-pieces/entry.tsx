import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import useTooltip from '@shared/hooks/Tooltip/useTooltip'
import { SimpleSearchField } from '@shared/components/SimpleSearchField'

const App = () => {
  const [handleMouse, tooltip] = useTooltip()
  const [search, setSearch] = useState('')
  useEffect(() => {
    document.body.addEventListener('mouseover', handleMouse)
    return () => document.body.removeEventListener('mouseover', handleMouse)
  }, [handleMouse])

  return (
    <>
      <button
        style={{ position: 'fixed', top: 0, left: 200, zIndex: 1 }}
        data-tooltip="Top"
        data-tooltip-delay="1"
      >
        At the top
      </button>
      <button
        style={{ position: 'fixed', top: 300, left: 200 }}
        data-tooltip="Middle"
        data-tooltip-delay="1"
      >
        In the middle
      </button>
      <div
        id="popup"
        onKeyDown={(e) =>
          e.key === 'Escape' && !e.defaultPrevented && document.body.classList.add('closed')
        }
      >
        <SimpleSearchField value={search} onChange={setSearch} autoFocus aria-label="Find people" />
      </div>
      {tooltip}
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
