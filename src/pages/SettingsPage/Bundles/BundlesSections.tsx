// What addons add to the Bundles page (bundles.section slot, @ynput/ayon-addon): rows below the
// toolbar of the selected bundle, such as the Power Pack's bundles history.
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { ContributionView, prefetchPiece, useContributions } from '@ynput/ayon-addon'
import type { BundlesContext, Contribution } from '@ynput/ayon-addon'
import { contributionTags } from '@ynput/ayon-addon/host'
import { useSlotInspector } from '@shared/components'
import { usePowerpack } from '@shared/context'

type Section = Contribution<'bundles.section'>

type ListedBundle = { name: string; isProduction?: boolean; isStaging?: boolean; isDev?: boolean }

// the place of a collapsed row, kept while it loads so the bundle below doesn't move
const ROW_HEIGHT = 36
const placeholder = <div style={{ height: ROW_HEIGHT, flexShrink: 0 }} />
const sectionStyle = { display: 'flex', flexDirection: 'column', flexShrink: 0, minWidth: 0 } as const

/**
 * The contributions to show, a power feature's only with a Power Pack licence, and their context:
 * `bundles` the list shows, the `selected` bundle names, and `onSelect` to select bundles.
 * `pending`: there were licensed ones last time, and AYON is still loading the addons' manifests
 * or checking the licence.
 */
export const useBundlesSections = (
  bundles: ListedBundle[],
  selected: string[],
  onSelect: (names: string[]) => void,
) => {
  const { contributions, isLoading: isLoadingManifests } = useContributions('bundles.section')
  const { powerLicense, isLoading, storedLicense } = usePowerpack()
  const sections = useMemo(
    () => contributions.filter((section) => !section.powerFeature || (powerLicense && !isLoading)),
    [contributions, powerLicense, isLoading],
  )
  // loaded with the page, so they are there when a bundle shows
  useEffect(() => {
    for (const section of sections) prefetchPiece(section.component)
  }, [sections])

  // selectBundle never changes and calls the latest onSelect
  const select = useRef(onSelect)
  select.current = onSelect
  const [selectBundle] = useState(() => (name: string) => select.current([name]))

  const listed = useMemo(
    () =>
      bundles.map(({ name, isProduction, isStaging, isDev }) => ({
        name,
        isProduction: !!isProduction,
        isStaging: !!isStaging,
        isDev: !!isDev,
      })),
    [bundles],
  )
  const context = useMemo<BundlesContext>(
    () => ({ bundles: listed, selected, selectBundle }),
    [listed, selected, selectBundle],
  )
  const pending = !sections.length && !!storedLicense && (isLoadingManifests || isLoading)
  return { sections, context, pending }
}

type Props = {
  sections: Section[]
  /** keep the place of a row that is still on its way, see `useBundlesSections` */
  pending: boolean
  /** memoized: the pieces re-render when it changes */
  context: BundlesContext
}

// each section in a column of its own, the page section's child, which carries the slot
// inspector's tags (the inspector's `display: contents` wrapper would leave the piece unsized).
// Memoized: the page re-renders often
const SectionPieces = ({ sections, context, pending }: Props) => {
  // re-renders when Show slots turns the tags on or off
  useSlotInspector()
  return pending ? (
    placeholder
  ) : (
    <>
      {sections.map((section) => (
        <div key={section.key} style={sectionStyle} {...contributionTags(section)}>
          <ContributionView
            contribution={section}
            context={context}
            piece="component"
            loading={placeholder}
            untagged
          />
        </div>
      ))}
    </>
  )
}

export const BundlesSections = memo(SectionPieces)
