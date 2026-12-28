import { Button, Dropdown, FormRow, SaveButton } from '@ynput/ayon-react-components'
import React, { useMemo } from 'react'
import { isManifestCompatibleWithKey } from '@helpers/platformTags'

const BundleDepsPicker = ({
  packages = [],
  value = {},
  initPackage = '',
  onChange,
  isUpdating,
  onSubmit,
  onRemove,
  onCancel,
}) => {
  const options = useMemo(
    () =>
      [...packages]
        // value.platform is a platform tag, show packages that can be used for it
        .filter((p) => value?.platform && isManifestCompatibleWithKey(p, value.platform))
        .map((p) => ({ label: p.filename, value: p.filename }))
        .sort((a, b) => b.label.localeCompare(a.label)),
    [packages, value?.platform],
  )

  const disabled = !options.length

  return (
    <>
      <FormRow label={value?.label}>
        <Dropdown
          options={options}
          value={[value?.file]}
          disabled={disabled}
          placeholder={
            disabled ? 'No packages for platform' : 'Select a dependency package file...'
          }
          onChange={onChange}
          onClear={() => onChange([])}
        />
      </FormRow>
      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          gap: 8,
          marginTop: 16,
        }}
      >
        {initPackage && (
          <Button
            icon="delete"
            variant="text"
            onClick={onRemove}
            disabled={isUpdating}
            style={{ marginRight: 'auto' }}
          >
            Remove package
          </Button>
        )}
        <Button onClick={onCancel}>Cancel</Button>
        <SaveButton active={value?.file !== initPackage} saving={isUpdating} onClick={onSubmit}>
          Update Bundle Package
        </SaveButton>
      </div>
    </>
  )
}

export default BundleDepsPicker
