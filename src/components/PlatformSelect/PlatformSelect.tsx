import { forwardRef, useMemo } from 'react'
import styled from 'styled-components'
import AddonCard from '@components/AddonCard/AddonCard'
import {
  getPlatformIcon,
  getPlatformLabel,
} from '@pages/AccountPage/DownloadsPage/DownloadsPageHelpers'
import { getPlatformTagLabel, isGenericPlatformTag, sortPlatformTags } from '@helpers/platformTags'

const Container = styled.div`
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: var(--base-gap-small);
  flex-wrap: wrap;
`

interface PlatformSelectProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'onSelect'> {
  // platform tags of the installers (windows, linux-rocky9-x86_64, darwin-arm64, ...)
  // one card per platform, selecting a platform selects all of its variants
  platforms: string[]
  selected: string[]
  onSelect: (platform: string) => void
}

const PlatformSelect = forwardRef<HTMLDivElement, PlatformSelectProps>(
  ({ platforms: platformTags, selected, onSelect, ...props }, ref) => {
    // platform -> its variant tags
    const platforms = useMemo(() => {
      const result: Record<string, string[]> = {}
      for (const tag of sortPlatformTags(platformTags)) {
        const platform = tag.split('-')[0]
        result[platform] = [...(result[platform] || []), tag]
      }
      return Object.entries(result)
    }, [platformTags])

    return (
      <Container ref={ref} {...props}>
        {platforms.map(([platform, tags]) => (
          <AddonCard
            key={platform}
            title={getPlatformLabel(platform)}
            name={platform}
            data-tooltip={
              tags.some((tag) => !isGenericPlatformTag(tag))
                ? `Includes: ${tags.map(getPlatformTagLabel).join(', ')}`
                : undefined
            }
            endContent={getPlatformIcon(platform)}
            icon={selected.includes(platform) ? 'check_circle' : 'circle'}
            isSelected={selected.includes(platform)}
            onClick={() => onSelect(platform)}
          />
        ))}
      </Container>
    )
  },
)

export default PlatformSelect
