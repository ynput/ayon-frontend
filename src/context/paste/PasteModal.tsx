import { useState } from 'react'
import { Button, InputTextarea, Dialog } from '@ynput/ayon-react-components'
import { getDialogKeyDown } from '@shared/util'
import { usePaste } from './PasteContextInstance'

const PasteModal = () => {
  const { closeModal } = usePaste()
  const [pastedData, setPastedData] = useState('')

  const footer = (
    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexDirection: 'row' }}>
      <Button onClick={() => closeModal(pastedData)} label="Submit" />
      <Button onClick={() => closeModal(null)} label="Cancel" />
    </div>
  )

  const header = (
    <p style={{ display: 'inline' }}>
      Paste Data
      <span style={{ display: 'inline-block', margin: '0px 8px' }}> - </span>
      <span>
        <a
          href="https://support.google.com/chrome/answer/114662?hl=en"
          target="_blank"
          rel="noreferrer noopener"
          style={{
            textDecoration: 'underline',
            fontSize: '14px',
            color: 'var(--md-sys-color-outline)',
          }}
          data-tooltip="Ensure your browser clipboard permissions are set to 'Allow'."
        >
          Why is pasting not working?
        </a>
      </span>
    </p>
  )

  return (
    <Dialog
      header={header}
      footer={footer}
      isOpen
      size="lg"
      onClose={() => closeModal(null)}
      // Enter in the textarea is a newline, elsewhere in the dialog it submits
      onKeyDown={getDialogKeyDown(() => closeModal(pastedData), {
        onClose: () => closeModal(null),
      })}
      style={{ width: '600px', height: '600px' }}
    >
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
        <InputTextarea
          value={pastedData}
          placeholder="Clipboard API is not supported by your browser. Please paste the data here."
          onChange={(e) => setPastedData(e.target.value)}
          style={{ width: '100%', flexGrow: 1 }}
        />
      </div>
    </Dialog>
  )
}

export default PasteModal
