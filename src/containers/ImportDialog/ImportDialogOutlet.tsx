import { lazyComponent } from '@shared/util'
import { useImportDialogContext } from './context/ImportDialogProviderInstance'

// the dialog's code (file parsing, column mapping) loads when an import starts
const ImportDialog = lazyComponent(() => import('./ImportDialog').then((m) => m.default))

const ImportDialogOutlet = () => (useImportDialogContext().importing ? <ImportDialog /> : null)

export default ImportDialogOutlet
