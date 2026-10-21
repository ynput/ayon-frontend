import React from 'react'
import { CellContext } from '@tanstack/react-table'
import { InputSwitch, InputText } from '@ynput/ayon-react-components'
import { AddonVersionCell } from './BundleAddonVersionCells'
import { useBundleAddonsTableContext, type AddonRow } from './BundleAddonsTableContext'
import { FilePath } from './Bundles.styled'
import * as Styled from './BundleForm.styled'

// interactive cells must not trigger row selection
const stopRowClick = (e: React.MouseEvent) => e.stopPropagation()

export const VersionCell = ({ row }: CellContext<AddonRow, any>) => {
  const { isProject, readOnly, productionAddons, selection, addons, onSetVersion } =
    useBundleAddonsTableContext()

  return (
    <Styled.AddonCell onClick={stopRowClick}>
      <AddonVersionCell
        addon={row.original}
        isProject={isProject}
        readOnly={readOnly}
        productionVersion={productionAddons[row.original.name]}
        selection={selection}
        addons={addons}
        onSetVersion={onSetVersion}
      />
    </Styled.AddonCell>
  )
}

export const PathCell = ({ row }: CellContext<AddonRow, any>) => {
  const { onDevChange } = useBundleAddonsTableContext()
  const { name, dev } = row.original

  return (
    <FilePath onClick={stopRowClick}>
      <InputSwitch
        checked={dev?.enabled}
        onChange={() => onDevChange?.([name], { value: !dev?.enabled, key: 'enabled' })}
      />
      <InputText
        value={dev?.path || ''}
        style={{ width: '100%' }}
        placeholder="/path/to/dev/addon/client"
        data-tooltip="Path to the client folder of the addon to run client side code live from source."
        onChange={(e) => onDevChange?.([name], { value: e.target.value, key: 'path' })}
        disabled={!dev?.enabled}
      />
    </FilePath>
  )
}
