import { Button, Icon } from '@ynput/ayon-react-components'
import React from 'react'
import styled from 'styled-components'
import PlatformVariantIcon from '@components/InstallerDownload/PlatformVariantIcon'
import {
  getInstallerVariantLabel,
  getPlatformTagLabel,
  parsePlatformTag,
} from '@helpers/platformTags'

const StyledRow = styled.div`
  display: flex;
  align-items: center;
  gap: var(--base-gap-large);
  min-height: 40px;
  width: 100%;

  .platform-icon {
    display: flex;
    flex-shrink: 0;

    svg {
      width: 20px;
      height: 20px;
      fill: var(--md-sys-color-on-surface);
    }
  }

  .text {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;

    span {
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    .package {
      font-size: 12px;
      color: var(--md-sys-color-on-surface-variant);

      &.empty {
        color: var(--md-sys-color-outline);
      }
    }
  }

  .warning {
    color: var(--md-sys-color-warning);
  }

  /* above the Button component own flex: 1 */
  && > button {
    flex: none;
    width: auto;
  }
`

// dependency package of one platform variant (platform tag) of the bundle
// warning: why the row needs attention (e.g. the launcher has no installer for the platform)
const BundleDepPackage = ({ children, tag, warning, onEdit, onRemove }) => {
  const parts = parsePlatformTag(tag)
  return (
    <StyledRow>
      <span className="platform-icon" data-tooltip={getPlatformTagLabel(tag)}>
        {parts && <PlatformVariantIcon platform={parts.platform} distro={parts.distro} />}
      </span>
      <span className="text">
        <span data-tooltip={getPlatformTagLabel(tag)}>{getInstallerVariantLabel(tag)}</span>
        <span
          className={children ? 'package' : 'package empty'}
          data-tooltip={children || undefined}
        >
          {children || 'None'}
        </span>
      </span>
      {warning && <Icon icon="warning" className="warning" data-tooltip={warning} />}
      <Button
        icon={children ? 'edit' : 'add'}
        variant="text"
        onClick={onEdit}
        data-tooltip={children ? 'Edit dependency package' : 'Add dependency package'}
      />
      {onRemove && (
        <Button
          icon="delete"
          variant="text"
          onClick={onRemove}
          data-tooltip="Remove dependency package"
        />
      )}
    </StyledRow>
  )
}

export default BundleDepPackage
