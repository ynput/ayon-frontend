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

    .installer,
    .note {
      font-size: 12px;
      color: var(--md-sys-color-outline);
    }

    .package {
      font-size: 12px;
      color: var(--md-sys-color-on-surface-variant);

      &.empty {
        color: var(--md-sys-color-outline);
      }

      .source {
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

// One bundle key (platform tag) with its dependency package.
// installer: filename of the launcher installer of the variant (launcher rows)
// packageName: package the variant uses, packageSource: label of the key it comes from,
//   when it is not the row's own key (fallback)
// note: extra line (e.g. which launchers use the key), noteTooltip: its full version
// warning: why the row needs attention
const BundleDepPackage = ({
  tag,
  installer,
  packageName,
  packageSource,
  note,
  noteTooltip,
  warning,
  onEdit,
  onRemove,
}) => {
  const parts = parsePlatformTag(tag)
  const hasOwnPackage = !!packageName && !packageSource
  return (
    <StyledRow>
      <span className="platform-icon" data-tooltip={getPlatformTagLabel(tag)}>
        {parts && <PlatformVariantIcon platform={parts.platform} distro={parts.distro} />}
      </span>
      <span className="text">
        <span data-tooltip={getPlatformTagLabel(tag)}>{getInstallerVariantLabel(tag)}</span>
        {installer && (
          <span className="installer" data-tooltip={installer}>
            {installer}
          </span>
        )}
        <span
          className={packageName ? 'package' : 'package empty'}
          data-tooltip={
            packageSource ? `${packageName} (from ${packageSource})` : packageName || undefined
          }
        >
          {/* the source first, long package names are cut */}
          {packageSource && <span className="source">From {packageSource}: </span>}
          {packageName || 'No dependency package'}
        </span>
        {note && (
          <span className="note" data-tooltip={noteTooltip || note}>
            {note}
          </span>
        )}
      </span>
      {warning && <Icon icon="warning" className="warning" data-tooltip={warning} />}
      <Button
        icon={hasOwnPackage ? 'edit' : 'add'}
        variant="text"
        onClick={onEdit}
        data-tooltip={
          hasOwnPackage
            ? 'Edit dependency package'
            : packageSource
            ? 'Set a dependency package for this variant'
            : 'Add dependency package'
        }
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
