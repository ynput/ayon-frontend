import { Dialog, Button, Spacer, SaveButton } from '@ynput/ayon-react-components'
import { FC } from 'react'
import { useVersionUploadContext } from '../context/version-upload'
import styled from 'styled-components'
import { getRequestErrorString } from '@shared/util'
import { lazyComponent } from '@shared/util/lazyComponent'

// the form (entity picker, uploader) loads when the dialog opens
const UploadVersionForm = lazyComponent(() =>
  import('./UploadVersionForm').then((m) => m.UploadVersionForm),
)

const toVersionString = (number: number) => {
  // Convert the number to a string
  let numStr = String(number)

  // Calculate how many zeros are needed for padding
  // If the number of digits is less than 3, we need 3 - numStr.length zeros.
  // Otherwise, no padding is needed.
  let paddingNeeded = Math.max(0, 3 - numStr.length)

  // Create the padding string
  let padding = '0'.repeat(paddingNeeded)

  // Combine to form the version string
  return `v${padding}${numStr}`
}

const ErrorMessage = styled.span`
  background-color: var(--md-sys-color-error-container);
  color: var(--md-sys-color-on-error-container);
  padding: var(--padding-s);
  border-radius: var(--border-radius-m);
`

interface UploadVersionDialogProps {}

export const UploadVersionDialog: FC<UploadVersionDialogProps> = () => {
  const {
    isOpen,
    onCloseVersionUpload,
    productId,
    taskId,
    projectName,
    form,
    latestVersion,
    handleFormChange,
    handleFormSubmit,
    isSubmitting,
    error,
    createdProductId,
    createdVersionId,
    matchedProduct,
  } = useVersionUploadContext()

  // Use existing productId if available, otherwise use created one
  const currentProductId = productId || createdProductId
  const currentVersionId = createdVersionId
  const hasError = typeof error === 'string' ? error.length > 0 : Boolean(error)

  const footer = (
    <div style={{ display: 'flex', flexDirection: 'row', gap: 8 }}>
      <Spacer />
      <Button onClick={onCloseVersionUpload} label="Cancel" variant="text" />
      <SaveButton
        type="submit"
        form="upload-version-form"
        label={`Create ${toVersionString(form.version)}`}
        icon={'upload'}
        active
        saving={isSubmitting}
      />
    </div>
  )

  const creatingOnEntityType = productId ? 'Product' : taskId ? 'Task' : 'Folder'
  const title = 'Create new version' + ' - ' + creatingOnEntityType

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onCloseVersionUpload}
      header={title}
      size="md"
      footer={footer}
      style={{ width: 600, maxHeight: '80vh' }}
    >
      <UploadVersionForm
        formData={form}
        minVersion={latestVersion}
        onChange={handleFormChange}
        onSubmit={handleFormSubmit}
        hidden={productId ? ['name', 'productType'] : matchedProduct ? ['productType'] : []}
        projectName={projectName}
        versionId={currentVersionId}
        productId={currentProductId}
      />
      {hasError && <ErrorMessage className="error">{getRequestErrorString(error)}</ErrorMessage>}
    </Dialog>
  )
}

export default UploadVersionDialog
