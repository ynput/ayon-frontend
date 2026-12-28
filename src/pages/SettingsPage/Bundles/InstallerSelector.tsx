import { DefaultValueTemplate, Dropdown } from '@ynput/ayon-react-components'
import React, { ReactNode } from 'react'
import * as Styled from './Bundles.styled'
import styled, { css } from 'styled-components'
import { getInstallerVariantLabel } from '@helpers/platformTags'

// platform tag, e.g. windows, darwin-arm64, linux-rocky9-x86_64
type PlatformTagValue = string

type InstallerOption = {
  version: string
  platforms?: PlatformTagValue[]
}

type InstallerSelectorProps = {
  value?: string[]
  options: InstallerOption[]
  onChange: (value: string[]) => void
  disabled?: boolean
}

const DefaultItemStyled = styled.span<{ $isSelected?: boolean }>`
  display: flex;
  gap: var(--base-gap-large);
  align-items: center;
  height: 30px;
  padding: 0 8px;
  padding-right: 40px;

  /* first child flex 1 */
  & > :first-child {
    flex: 1;
  }

  ${({ $isSelected }) =>
    $isSelected &&
    css`
      background-color: var(--md-sys-color-primary-container);
      color: var(--md-sys-color-on-primary-container);
      /* remove hover */
      &:hover {
        background-color: var(--md-sys-color-primary-container-hover);
      }
      :active {
        background-color: var(--md-sys-color-primary-container-active);
      }
    `}
`

const SelectedVersion = styled.span`
  flex: 1;
`

// One tag per platform, so the version stays readable however many variants it has.
// The tooltip names the variants.
const PlatformTags: React.FC<{ platforms?: PlatformTagValue[] }> = ({ platforms = [] }) => {
  const groups = new Map<string, PlatformTagValue[]>()
  for (const tag of platforms) {
    const platform = tag.split('-')[0]
    groups.set(platform, [...(groups.get(platform) || []), tag])
  }

  return (
    <>
      {[...groups].map(([platform, tags]) => (
        <Styled.PlatformTag
          key={platform}
          $platform={platform}
          data-tooltip={tags.map(getInstallerVariantLabel).join(', ')}
        >
          {platform === 'darwin' ? 'macOS' : platform}
          {tags.length > 1 && ` (${tags.length})`}
        </Styled.PlatformTag>
      ))}
    </>
  )
}

const VersionAndPlatformTemplate: React.FC<{
  version?: string[]
  platforms?: PlatformTagValue[]
}> = ({ version = [], platforms = [] }) => {
  return (
    <DefaultValueTemplate
      value={version}
      // replaces the whole value, left out without a version to keep the placeholder
      childrenCustom={
        version.length ? (
          <>
            <SelectedVersion>{version}</SelectedVersion>
            <PlatformTags platforms={platforms} />
          </>
        ) : undefined
      }
    />
  )
}

const InstallerSelector: React.FC<InstallerSelectorProps> = ({
  value = [],
  options,
  onChange,
  disabled,
}) => {
  // find option from value
  const selectedOption = options.find((o) => o.version === value[0])

  return (
    <Dropdown
      {...{ value, options, onChange, disabled }}
      dataKey="version"
      widthExpand
      valueTemplate={(): ReactNode => (
        <VersionAndPlatformTemplate version={value} platforms={selectedOption?.platforms} />
      )}
      itemTemplate={(option: InstallerOption, isActive: boolean): ReactNode => {
        return (
          <DefaultItemStyled
            $isSelected={isActive}
            data-testid={`installer-option-${option.version}`}
          >
            <span>{option.version}</span>
            <PlatformTags platforms={option.platforms} />
          </DefaultItemStyled>
        )
      }}
    />
  )
}

export default InstallerSelector
