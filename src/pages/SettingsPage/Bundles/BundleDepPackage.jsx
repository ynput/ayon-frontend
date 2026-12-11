import { Button, FormRow } from '@ynput/ayon-react-components'
import React from 'react'
import styled from 'styled-components'

const StyledFormRow = styled(FormRow)`
  .field {
    flex-direction: row;
    display: flex;
    align-items: center;
    gap: var(--base-gap-large);

    & > span {
      flex: 1;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
      margin-right: 16px;

      &.empty {
        color: var(--md-sys-color-outline);
      }
    }
  }
`

const BundleDepPackage = ({ children, label, onEdit, onRemove }) => {
  return (
    <StyledFormRow label={label}>
      <Button
        icon={children ? 'edit' : 'add'}
        variant="text"
        onClick={onEdit}
        data-tooltip={children ? 'Edit dependency package' : 'Add dependency package'}
      />
      <span data-tooltip={children || undefined} className={children ? undefined : 'empty'}>
        {children || 'None'}
        {/* <span> (author)</span> */}
      </span>
      {onRemove && (
        <Button
          icon="delete"
          variant="text"
          onClick={onRemove}
          data-tooltip="Remove platform variant"
        />
      )}
    </StyledFormRow>
  )
}

export default BundleDepPackage
