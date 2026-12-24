import { Button } from '@ynput/ayon-react-components'

type LauncherToastProps = {
  onDownload: () => void
}

export const LauncherToast = ({ onDownload }: LauncherToastProps) => (
  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
    AYON launcher has not picked up this action yet.
    <Button onClick={onDownload}>Get launcher</Button>
  </div>
)
