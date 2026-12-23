import React, { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'react-toastify'
import { BorderedSection, Button, Spacer, Toolbar } from '@ynput/ayon-react-components'
import * as Styled from './Bundles.styled'
import BundleForm from './BundleForm'
import BundleDeps from './BundleDeps'
import { DescriptionSection } from '@shared/components/DetailsPanelDetails'
import { getRequestErrorString } from '@shared/util'
import { cloneDeep, omit, upperFirst } from 'lodash'
import BundleCompare from './BundleCompare'
import BundleChecks from './BundleChecks/BundleChecks'
import useAddonSelection from './useAddonSelection'
import {
  useUpdateBundleMutation,
  useListBundlesQuery,
  useCheckBundleCompatibilityQuery,
} from '@shared/api'
import { getPlatformShortcutKey, KeyMode } from '@shared/util/platform'
import type { Addon } from './types'
import { useAddonSearchContext } from '@pages/SettingsPage/Bundles/context/addon-search'

type Installer = { version: string; platforms?: string[] }
type Bundle = {
  name: string
  isProduction?: boolean
  isStaging?: boolean
  isProject?: boolean
  installerVersion?: string | null
  addons?: Record<string, string | null>
  addonDevelopment?: Record<string, { enabled?: boolean; path?: string }>
  activeUser?: string | null
  isDev?: boolean
  createdAt?: string
  updatedAt?: string
  description?: string | null
}

// Addon type now imported from ./types

const withInheritedAddons = (
  bundle: Bundle,
  addons: Addon[],
  productionAddons: Record<string, string | null>,
): Bundle => {
  if (!bundle.isProject) return bundle
  // if this is a project bundle, it only contains addons, that
  // allow project-level override of the bundle. the rest of the addons
  // is inherited from the studio bundle. so at this point, we fill
  // formData.addons with the inherited addons from the project production
  // in order to have working bundle checks.
  // Inherited addons are removed upon saving server-side, so we can
  // keep them in formData safely
  //
  // BundlesAddonList shows inherited addons differently
  // ATM this does not support inheriting from the staging bundle as we'd need
  // an additional switch somewhere to select the enviroment.
  const result = { ...bundle, addons: { ...bundle.addons } }
  for (const addon of addons) {
    const prodVersion = productionAddons[addon.name]
    if (addon.projectCanOverrideAddonVersion) continue // skip addons that allow project-level override
    if (!prodVersion) continue // skip addons that are not in the production bundle
    result.addons[addon.name] = prodVersion
  }
  return result
}

type BundleDetailProps = {
  selectedBundles?: Bundle[]
  onDuplicate: (name: string) => void
  installers: Installer[]
  toggleBundleStatus: (state: 'staging' | 'production', name: string) => void
  /** below the toolbar */
  sections?: React.ReactNode
}

const BundleDetail: React.FC<BundleDetailProps> = ({
  selectedBundles = [],
  onDuplicate,
  installers,
  toggleBundleStatus,
  sections,
}) => {
  const [selectedBundle, setSelectedBundle] = useState<string | null>(null)

  const [formData, setFormData] = useState<Bundle | any>({} as Bundle)
  const [selectedAddons, setSelectedAddons] = useState<Addon[]>([])
  const [updateBundle] = useUpdateBundleMutation()
  const { filteredAddons, addons } = useAddonSearchContext()

  // list of all bundles because we need production versions of addons
  let { data: { bundles = [] } = {} } = useListBundlesQuery({ archived: true })
  const currentProductionAddons = useMemo(
    () => bundles.find((b) => b.isProduction)?.addons || {},
    [bundles],
  )

  // data for first selected bundle
  const bundle = useMemo(() => {
    return selectedBundles.find((b) => b.name === selectedBundle) as Bundle
  }, [selectedBundles, selectedBundle])

  const bundleStates = [
    {
      name: 'staging',
      active: selectedBundles.length > 1 ? false : bundle?.isStaging,
    },
    {
      name: 'production',
      active: selectedBundles.length > 1 ? false : bundle?.isProduction,
    },
  ]

  // Select addon if query search has addon=addonName
  const addonListRef = useRef<any>()
  const { selectAndScrollToAddon } = useAddonSelection<Addon>(
    filteredAddons,
    setSelectedAddons,
    addonListRef,
    [formData],
  )

  // switching a server addon version on a saved bundle can break it, so it is checked like a new one.
  // Every change is saved right away, so the check runs on the saved bundle (the server refuses a
  // change that would break it, and then the bundle keeps its version).
  const showChecks = selectedBundles.length === 1 && !!bundle
  // the description and dates don't affect compatibility
  const bundleCheckModel = useMemo(
    () =>
      bundle &&
      omit(withInheritedAddons(bundle, addons, currentProductionAddons), [
        'description',
        'createdAt',
        'updatedAt',
      ]),
    [bundle, addons, currentProductionAddons],
  )
  const {
    currentData: bundleCheckData = {},
    isFetching: isFetchingCheck,
    isError: isCheckError,
  } = useCheckBundleCompatibilityQuery(
    { bundleModel: bundleCheckModel as any },
    { skip: !showChecks },
  ) as any

  const handleIssueClick = (addonName: string) => {
    const addon = addons.find((a) => a.name === addonName)
    if (addon) selectAndScrollToAddon(addon)
  }

  // every time we select a new bundle, update the form data
  useEffect(() => {
    if (selectedBundles.length) {
      const selectedBundleData = selectedBundles.find((b) => b.name === selectedBundle)

      if (!selectedBundleData) {
        const mbundle = cloneDeep(selectedBundles[0])
        setSelectedBundle(selectedBundles[0].name)

        setFormData(withInheritedAddons(mbundle, addons, currentProductionAddons))
      }
    }
  }, [selectedBundles, selectedBundle, addons, currentProductionAddons])

  const handleDescriptionSave = async (value: string) => {
    const description = value.trim() ? value : null
    if (description === (bundle.description || null)) return
    // patch is not part of the api args, it feeds the optimistic update
    const args = {
      bundleName: bundle.name,
      bundlePatchModel: { description },
      patch: { ...bundle, description },
    }
    try {
      await updateBundle(args).unwrap()
      toast.success('Bundle description saved')
    } catch (error) {
      toast.error(getRequestErrorString(error) || 'Failed to save bundle description')
    }
  }

  const handleAddonAutoSave = async (addonNames: string[], version: string | null) => {
    try {
      await updateBundle({
        bundleName: bundle.name,
        bundlePatchModel: { addons: Object.fromEntries(addonNames.map((a) => [a, version])) },
      }).unwrap()
      toast.success(`Bundle addon updated ${addonNames.join(', ')}: ${version}`)
    } catch (error) {
      toast.error((error as any)?.data?.detail || 'Failed to update bundle addon')
    }
  }

  return (
    <>
      {/** Cast styled button to any to allow transient $hl prop */}
      {(() => null)()}
      <Toolbar>
        <Spacer />
        <>
          {bundleStates.map(({ name, active }) => {
            const BadgeButton: any = Styled.BadgeButton
            return (
              <BadgeButton
                key={name}
                $hl={active ? name : null}
                icon={active ? 'check' : undefined}
                onClick={() => toggleBundleStatus(name as 'staging' | 'production', bundle.name)}
                disabled={selectedBundles.length > 1}
                data-tooltip={`${!active ? 'Set' : 'Unset'} bundle to ${name}`}
              >
                {active ? upperFirst(name) : `Set ${name}`}
              </BadgeButton>
            )
          })}
        </>
        <Button
          label="Duplicate and edit"
          icon="edit_document"
          onClick={() => onDuplicate(bundle.name)}
          disabled={selectedBundles.length > 1}
          data-tooltip="Creates new duplicated bundle"
          data-shortcut={getPlatformShortcutKey('D', [KeyMode.Shift])}
        />
      </Toolbar>
      {sections}
      {selectedBundles.length > 1 && selectedBundles.length < 5 ? (
        <BundleCompare bundles={selectedBundles as any} addons={filteredAddons as any} />
      ) : (
        <BundleForm
          isNew={false}
          addonListRef={addonListRef}
          {...{ selectedAddons, setSelectedAddons, formData, setFormData, installers }}
          onAddonAutoUpdate={handleAddonAutoSave}
          createdAt={(bundle ?? selectedBundles[0])?.createdAt}
          updatedAt={(bundle ?? selectedBundles[0])?.updatedAt}
        >
          <BundleDeps bundle={bundle} onChange={undefined as any} />
          {bundle && (
            <DescriptionSection
              key={bundle.name}
              description={bundle.description || ''}
              isLarge={false}
              isMixed={false}
              enableEditing
              isLoading={false}
              onChange={handleDescriptionSave}
            />
          )}
          {showChecks && (
            <BorderedSection title="Checks" autoHeight showHeader withPadding>
              <BundleChecks
                check={bundleCheckData}
                isLoading={isFetchingCheck}
                isCheckError={isCheckError}
                onIssueClick={handleIssueClick}
              />
            </BorderedSection>
          )}
        </BundleForm>
      )}
    </>
  )
}

export default BundleDetail
