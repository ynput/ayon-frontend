import { useRef, useState } from 'react'
import { Dialog } from '@ynput/ayon-react-components'
import AddonUpload, { type AddonUploadType } from '@pages/SettingsPage/AddonInstall/AddonUpload'
import { confirmDialog } from '@shared/components/ConfirmDialog'
import { toast } from 'react-toastify'
import styled from 'styled-components'
import { useAddonInstallEvents } from './useAddonInstallEvents'

const StyledDialog = styled(Dialog)`
  &:focus-visible {
    outline: none;
  }
`

interface AddonDialogProps {
  // what the open dialog uploads
  uploadOpen: AddonUploadType | false
  setUploadOpen: (type: AddonUploadType | false) => void
  uploadHeader?: string | null
  // which uploads "Manage uploads" lists
  manager?: string | null
}

const AddonDialog = ({ uploadOpen, setUploadOpen, uploadHeader, manager }: AddonDialogProps) => {
  // keep track is an addon was installed
  const [isUploading, setIsUploading] = useState(false)
  const abortController = useRef(new AbortController())
  const [manageMode, setManageMode] = useState(false)
  const { setInstallIds, isInstalling, installError } = useAddonInstallEvents()

  const handleAddonInstallFinish = () => {
    if (!isUploading) {
      setUploadOpen(false)
      setIsUploading(false)
      return
    }

    confirmDialog({
      header: 'Cancel upload operation',
      message: (
        <>
          <p>This action will stop the files upload from completing.</p>
          <p>Are you sure you want to cancel?</p>
        </>
      ),
      accept: () => {
        toast.error('Upload was cancelled')
        abortController.current.abort()
        abortController.current = new AbortController()
        setUploadOpen(false)
        setIsUploading(false)
      },
    })
  }

  return (
    <StyledDialog
      isOpen={!!uploadOpen}
      style={{ width: manageMode ? 800 : 400, height: 400, overflow: 'hidden' }}
      header={uploadHeader || 'Upload addon'}
      size="md"
      tabIndex={-1}
      onClose={handleAddonInstallFinish}
      enableBackdropClose={false}
    >
      {uploadOpen && (
        <AddonUpload
          abortController={abortController.current}
          onClose={handleAddonInstallFinish}
          type={uploadOpen}
          manager={manager ?? undefined}
          manageMode={manageMode}
          setManageMode={setManageMode}
          onUploadStateChange={setIsUploading}
          onAddonInstall={setInstallIds}
          isInstalling={isInstalling}
          installError={installError}
        />
      )}
    </StyledDialog>
  )
}

export default AddonDialog
