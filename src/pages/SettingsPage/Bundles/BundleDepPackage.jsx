import { Button, Icon } from '@ynput/ayon-react-components'
import React from 'react'
import clsx from 'clsx'
import PlatformVariantIcon from '@components/InstallerDownload/PlatformVariantIcon'
import { parsePlatformTag } from '@helpers/platformTags'
import * as Styled from './BundleDeps.styled'

// One bundle key with its dependency package (row: see @helpers/bundleDepGroups).
// platform: set when the row stands for the whole platform, a variant row otherwise
const BundleDepPackage = ({ row, platform, platformLabel, onEdit }) => {
  const parts = parsePlatformTag(row.tag)
  const label = platformLabel || row.label
  const action = row.isOwnPackage ? 'Edit dependency package' : 'Add dependency package'
  return (
    <Styled.Row className={clsx({ variant: !platform })}>
      {platform && <span className="chevron" />}
      <span className="info" data-tooltip={row.tooltip}>
        <span className="platform-icon">
          <PlatformVariantIcon
            platform={platform || parts?.platform}
            distro={platform ? null : parts?.distro}
          />
        </span>
        <span className="text">
          <span className="label">{label}</span>
          <span className={clsx('value', { muted: !row.isOwnPackage || row.warning })}>
            {row.text}
          </span>
        </span>
      </span>
      {row.warning && <Icon icon="warning" className="warning" data-tooltip={row.warning} />}
      <Button
        icon={row.isOwnPackage ? 'edit' : 'add'}
        variant="text"
        onClick={onEdit}
        aria-label={`${action}: ${label}`}
        data-tooltip={action}
      />
    </Styled.Row>
  )
}

export default BundleDepPackage
