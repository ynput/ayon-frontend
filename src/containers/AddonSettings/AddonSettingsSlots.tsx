// What addons add to the settings editor (@ynput/ayon-addon): sections above the settings
// (addonSettings.section) and tabs in its side panel (addonSettings.tab), after AYON's own
// "Changes" tab. A power feature's only with a Power Pack licence; site settings have none.
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ContributionView, prefetchPiece, useContributions } from '@ynput/ayon-addon'
import type { AddonSettingsContext, Contribution } from '@ynput/ayon-addon'
import { Spacer, Toolbar } from '@ynput/ayon-react-components'
import type { IconType } from '@ynput/ayon-react-components'
import { PanelAddonTab, TabbedPanel } from '@shared/components'
import type { TabbedPanelTab } from '@shared/components'
import * as Styled from './AddonSettingsSlots.styled'
import { usePowerpack } from '@shared/context'

type Section = Contribution<'addonSettings.section'>
type Tab = Contribution<'addonSettings.tab'>

const CHANGES_TAB = 'changes'

/** Whether a contribution shows: a power feature's only with a licence. */
const useLicensed = () => {
  const { powerLicense, isLoading } = usePowerpack()
  return useCallback(
    (item: { powerFeature?: boolean }) => !item.powerFeature || (powerLicense && !isLoading),
    [powerLicense, isLoading],
  )
}

/** The sections to show once the editor shows an addon, and the tabs, which show without one. */
export const useAddonSettingsSlots = (siteSettings: boolean, hasAddons: boolean) => {
  const licensed = useLicensed()
  const { contributions: allSections } = useContributions('addonSettings.section')
  const { contributions: allTabs } = useContributions('addonSettings.tab')
  const sections = useMemo(
    () => (siteSettings || !hasAddons ? [] : allSections.filter(licensed)),
    [siteSettings, hasAddons, allSections, licensed],
  )
  const tabs = useMemo(
    () => (siteSettings ? [] : allTabs.filter(licensed)),
    [siteSettings, allTabs, licensed],
  )
  // the sections load with the page, so they are there when an addon is selected
  useEffect(() => {
    if (!siteSettings) for (const section of allSections.filter(licensed)) prefetchPiece(section.component)
  }, [siteSettings, allSections, licensed])
  return { sections, tabs, licensed }
}

type SectionsProps = {
  sections: Section[]
  /** memoized: the sections re-render when it changes */
  context: AddonSettingsContext
}

// in a column of their own, full width: the editor's column centres what it does not stretch,
// and the inspector's wrappers (developer mode) keep a section from being stretched
const Sections = ({ sections, context }: SectionsProps) =>
  sections.length ? (
    <Styled.Sections>
      {sections.map((section) => (
        <ContributionView key={section.key} contribution={section} context={context} />
      ))}
    </Styled.Sections>
  ) : null

// Memoized: the editor re-renders on every edit
export const AddonSettingsSections = memo(Sections)

type SidePanelProps = {
  /** the addons' tabs that show (useAddonSettingsSlots) */
  tabs: Tab[]
  /** memoized */
  context: AddonSettingsContext
  hasChanges: boolean
  /** AYON's Clear all and Save changes buttons */
  toolbar: ReactNode
  /** AYON's unsaved changes */
  changes: ReactNode
}

/**
 * The editor's side panel: the toolbar and the unsaved changes, as before, without addon tabs.
 * With them, a panel like the details panels: "Changes" first, with the toolbar under its title,
 * and the addons' tabs after it. Without unsaved changes the first addon tab shows; new unsaved
 * changes open "Changes", and once they are saved or cleared the first addon tab shows again.
 */
export const AddonSettingsSidePanel = ({
  tabs,
  context,
  hasChanges,
  toolbar,
  changes,
}: SidePanelProps) => {
  const firstTab = tabs[0]?.key
  const [selected, setSelected] = useState<string | undefined>()
  // a tab whose addon is gone falls back to the first one
  const known = selected === CHANGES_TAB || tabs.some((tab) => tab.key === selected)
  const open = known && selected ? selected : hasChanges ? CHANGES_TAB : firstTab ?? CHANGES_TAB

  // unsaved changes appear: show them; they are saved or cleared: back to the first addon tab
  const hadChanges = useRef(hasChanges)
  useEffect(() => {
    if (hasChanges !== hadChanges.current) setSelected(hasChanges ? CHANGES_TAB : undefined)
    hadChanges.current = hasChanges
  }, [hasChanges])

  // the addons' tabs are drawn as the panel's own, right after "Changes"
  const panelTabs = useMemo<TabbedPanelTab[]>(
    () => [
      {
        id: CHANGES_TAB,
        label: 'Changes',
        icon: 'edit_note',
        // Clear all and Save under the title
        header: { children: <Styled.HeaderToolbar>{toolbar}</Styled.HeaderToolbar> },
        render: () => <Styled.Changes>{changes}</Styled.Changes>,
      },
      ...tabs.map(
        (tab): TabbedPanelTab => ({
          id: tab.key,
          label: tab.label,
          icon: tab.icon as IconType,
          header: false,
          render: () => <PanelAddonTab key={tab.key} contribution={tab} context={context} />,
        }),
      ),
    ],
    [tabs, context, changes, toolbar],
  )

  if (!tabs.length)
    return (
      <>
        <Toolbar>
          <Spacer />
          {toolbar}
        </Toolbar>
        {changes}
      </>
    )

  return (
    <Styled.Panel>
      <TabbedPanel
        tabs={panelTabs}
        selected={open}
        onChange={setSelected}
        showLabels
      />
    </Styled.Panel>
  )
}
