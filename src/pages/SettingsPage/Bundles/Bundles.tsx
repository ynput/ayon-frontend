import { useState, useMemo, useEffect } from 'react'
import type { TableListHeaderItem } from '@shared/components/TableListHeader'
import BundleList from './BundleList'
import BundleDetail from './BundleDetail'
import { Button, Section } from '@ynput/ayon-react-components'
import * as Styled from './Bundles.styled'
import { useListBundlesQuery, type BundleModel, type UpdateBundleApiArg } from '@shared/api'
import { useUpdateBundleMutation, bundlesQueries } from '@shared/api'
import getNewBundleName from './getNewBundleName'
import NewBundle from './NewBundle'
import { useListInstallersQuery } from '@queries/installers/getInstallers'
import { useListAddonsQuery } from '@shared/api'
import { upperFirst } from 'lodash'
import { toast } from 'react-toastify'
import AddonDialog from '@components/AddonDialog/AddonDialog'
import { useGetAddonSettingsQuery } from '@queries/addonSettings'
import getLatestSemver from './getLatestSemver'
import { useAppDispatch, useAppSelector } from '@state/store'
import type { AddonUploadType } from '@pages/SettingsPage/AddonInstall/AddonUpload'
import type { Addon } from './types'
import { useLocalStorage } from '@shared/hooks'
import { getRequestErrorString } from '@shared/util'
import { Splitter, SplitterPanel } from '@shared/components/Splitter'
import { useSearchParams } from 'react-router-dom'
import Shortcuts from '@containers/Shortcuts'
import CopyBundleSettingsDialog from './CopyBundleSettingsDialog/CopyBundleSettingsDialog'
import BundleFormLoading from './BundleFormLoading'
import { AddonSearchProvider } from '@pages/SettingsPage/Bundles/context/addon-search'
import { BundlesSections, useBundlesSections } from './BundlesSections'

type BundleStatus = 'production' | 'staging' | 'dev'
type BundleStatusKey = 'isProduction' | 'isStaging' | 'isDev'

// a bundle that takes a status, once the copy settings dialog is confirmed
interface PendingStatusChange {
  name: string
  statusKey: BundleStatusKey
  patch: BundleModel
  oldBundle?: BundleModel
  settingDev: boolean
}

interface CopySettingsState {
  env: BundleStatus | null
  bundle: BundleModel | null
  previous?: BundleModel | null
  pendingChange?: PendingStatusChange | null
}

// `patch` shows the change in the list right away (updateBundles.ts), it is not sent
const withPatch = (args: UpdateBundleApiArg, patch: BundleModel) => ({ ...args, patch })

// what the new bundle form starts with
type NewBundleData = Partial<BundleModel> & { name: string }

const Bundles = () => {
  const userName = useAppSelector((state) => state.user.name)
  const developerMode = useAppSelector((state) => state.user.attrib.developerMode)
  const isDeveloper = useAppSelector((state) => state.user.data.isDeveloper)
  const dispatch = useAppDispatch()
  // addon upload dialog
  const [uploadOpen, setUploadOpen] = useState<AddonUploadType | false>(false)

  // table selection
  const [selectedBundles, setSelectedBundles] = useState<string[]>([])

  // open bundle details
  // set a bundle name to open the new bundle form, plus add any extra data
  const [newBundleOpen, setNewBundleOpen] = useState<NewBundleData | null>(null)

  // show copy settings dialog
  const initCopySettingsBundle: CopySettingsState = {
    env: null,
    bundle: null,
    previous: null,
    pendingChange: null,
  }
  const [copySettingsBundle, setCopySettingsBundle] =
    useState<CopySettingsState>(initCopySettingsBundle)

  const closeCopySettings = () => {
    setCopySettingsBundle(initCopySettingsBundle)
  }

  const [showArchived, setShowArchived] = useLocalStorage('bundles-archived', true)
  const [showProject, setShowProject] = useLocalStorage('bundles-project', false)

  // REDUX QUERIES
  const {
    data: { bundles = [] } = {},
    isLoading,
    isFetching,
    isError,
    error,
  } = useListBundlesQuery({ archived: true })
  // GET INSTALLERS
  const { data: { installers = [] } = {}, isLoading: isLoadingInstallers } = useListInstallersQuery(
    {},
  )
  // GET ADDONS
  const { data: { addons = [] } = {}, isLoading: isLoadingAddons } = useListAddonsQuery({})

  // filter out archived bundles if showArchived is true
  let bundleList = useMemo(() => {
    if (!showArchived) {
      return [...bundles]
        .filter((bundle) => !bundle.isArchived)
        .sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime())
    }
    return bundles
  }, [bundles, showArchived])

  // filter out isDev bundles for non-developers
  bundleList = useMemo(() => {
    if (!isDeveloper) {
      return [...bundleList].filter((bundle) => !bundle.isDev)
    }
    return bundleList
  }, [bundleList, isDeveloper])

  // filter out isProject bundles if showProject is false
  bundleList = useMemo(() => {
    if (!showProject) {
      return [...bundleList].filter((bundle) => !bundle.isProject)
    }
    return bundleList
  }, [bundleList, showProject])

  const getBundleFromQuery = (param: string | null) => {
    if (!param) return null

    if (param === 'latest') {
      return bundleList[0]
    } else if (param === 'prod') {
      return bundleList.find((b) => b.isProduction)
    } else if (param) {
      return bundleList.find((b) => b.name === param)
    } else if (isDeveloper) {
      return bundleList.find((b) => b.isDev && b.activeUser === userName)
    }
  }

  const [searchParams, setSearchParams] = useSearchParams()
  // if there is a url query ?bundle={name} = latest then select the bundle and remove the query
  // if selected = prod then select the production bundle
  useEffect(() => {
    if (isLoading) {
      return
    }

    const duplicateParam = searchParams.get('duplicate')

    if (duplicateParam) {
      const foundDuplicate = getBundleFromQuery(duplicateParam)
      if (foundDuplicate) {
        handleDuplicateBundle(foundDuplicate.name)
      }
      // delete
      searchParams.delete('duplicate')
      setSearchParams(searchParams)
    }
  }, [searchParams, isLoading, bundleList])

  useEffect(() => {
    if (isLoading) {
      return
    }

    const bundleParam = searchParams.get('bundle')
    // if bundleParam = latest then select the latest bundle createdAt
    const foundBundle = getBundleFromQuery(bundleParam)

    if (foundBundle) {
      setSelectedBundles([foundBundle.name])
    } else {
      const productionBundle = bundleList.filter((e) => e.isProduction)
      if (productionBundle.length > 0) {
        setSelectedBundles([productionBundle[0].name])
      } else if (bundleList.length > 0) {
        setSelectedBundles([bundleList[0].name])
      }
    }
  }, [searchParams, isLoading])

  // REDUX MUTATIONS
  const [updateBundle] = useUpdateBundleMutation()

  // get latest core version
  const coreAddonLatestVersion = useMemo(() => {
    const coreAddonVersions = addons.find((addon) => addon.name === 'core')?.versions || {}
    return getLatestSemver(Object.keys(coreAddonVersions))
  }, [addons])

  // get core addon settings for version
  const { data: coreAddonSettings } = useGetAddonSettingsQuery(
    {
      addonName: 'core',
      addonVersion: coreAddonLatestVersion,
    },
    { skip: !coreAddonLatestVersion },
  )

  // get studio name from core addon settings
  const studioName = useMemo(() => {
    return coreAddonSettings?.studio_name
  }, [coreAddonSettings])

  const bundlesData = useMemo(() => {
    if (!(bundleList && selectedBundles.length)) {
      return []
    }
    const result = bundleList.filter((bundle) => selectedBundles.includes(bundle.name))

    return result
  }, [bundleList, selectedBundles])

  // takes an array of installer objects (installers) and groups them by version.
  // The result is an array of objects, each containing a version number and an array of platforms for that version.
  const installerVersions = useMemo(() => {
    if (!installers) return []

    const r: Record<string, string[]> = {}
    for (const installer of installers) {
      if (r[installer.version]) {
        r[installer.version].push(installer.platform)
      } else {
        r[installer.version] = [installer.platform]
      }
    }

    return Object.entries(r).map(([version, platforms]) => ({
      platforms: platforms.sort(),
      version,
    }))
  }, [installers])

  const handleBundleSelect = (names: string[]) => {
    setSelectedBundles(names)
    setNewBundleOpen(null)
  }

  const handleNewBundleStart = () => {
    const name = getNewBundleName(studioName, bundleList)
    setNewBundleOpen({ name })
  }

  const handleNewBundleEnd = (name: string) => {
    setNewBundleOpen(null)
    setSelectedBundles([name])
  }

  const getVersionedName = (name: string) => {
    let newName
    const versionNumber = parseInt(name.split('-').pop() ?? '')
    if (!isNaN(versionNumber)) {
      newName = name.replace(/(\d+)$/, () => {
        return (versionNumber + 1).toString().padStart(2, '0')
      })
    } else {
      newName = `${name}-01`
    }

    // if there is no xx at the end, add 01
    if (newName === name) {
      newName += '-01'
    }

    return newName
  }

  const handleDuplicateBundle = (name: string) => {
    // get the bundle data
    const bundle = bundleList.find((b) => b.name === name)
    if (!bundle) return

    let newName = getVersionedName(name)

    const bundleNames = bundleList.map((b) => b.name)
    // make sure the new name doesn't already exist
    while (bundleNames.includes(newName)) {
      newName = getVersionedName(newName)
    }

    const duplicatedAddons = { ...bundle.addons }
    const installedAddonNames = new Set(addons.map((a) => a.name))
    // ensure that all addons are installed and delete the ones that are not
    for (const addonName in duplicatedAddons) {
      if (!installedAddonNames.has(addonName)) {
        delete duplicatedAddons[addonName]
      }
    }

    setNewBundleOpen({
      name: newName,
      addons: duplicatedAddons,
      installerVersion: bundle.installerVersion,
      dependencyPackages: bundle.dependencyPackages,
      description: bundle.description,
      isArchived: false,
      isStaging: false,
      isProduction: false,
    })
    setSelectedBundles([])
  }

  const toggleBundleStatus = async (status: BundleStatus, activeBundle: string) => {
    const statusKey = `is${upperFirst(status)}` as BundleStatusKey
    const bundle = bundleList.find((b) => b.name === activeBundle)
    if (!bundle) return

    const { name, [statusKey]: isActive } = bundle
    const newActive = !isActive
    const patch = { ...bundle, [statusKey]: newActive }

    if (newActive) {
      const oldBundle = bundleList.find((b) => b.name !== name && b[statusKey])

      // Check if any source bundles exist to copy settings from
      const hasSource =
        oldBundle ||
        bundleList.find((b) => b.name !== name && b.isProduction) ||
        bundleList.find((b) => b.name !== name && b.isStaging) ||
        (isDeveloper && bundleList.find((b) => b.name !== name && b.isDev))

      if (hasSource) {
        // Open dialog — let user confirm, cancel, or copy
        setCopySettingsBundle({
          bundle: patch,
          env: status,
          previous: oldBundle,
          pendingChange: { name, statusKey, patch, oldBundle, settingDev: statusKey === 'isDev' },
        })
      } else {
        // No source bundles to copy from — set tag directly
        try {
          await updateBundle(
            withPatch({ bundleName: name, bundlePatchModel: { [statusKey]: true } }, patch),
          ).unwrap()
        } catch {
          toast.error(`Error setting bundle ${name} as ${status}`)
        }
      }
    } else {
      // Unsetting tag - still immediate
      try {
        await updateBundle(
          withPatch({ bundleName: name, bundlePatchModel: { [statusKey]: newActive } }, patch),
        ).unwrap()
      } catch {
        toast.error(`Error unsetting ${status} on bundle ${name}`)
      }
    }
  }

  const handleConfirmTagChange = async () => {
    const { pendingChange } = copySettingsBundle
    if (!pendingChange) return

    const { name, statusKey, patch, oldBundle, settingDev } = pendingChange
    let undoOldBundle: (() => void) | undefined

    try {
      // Optimistically update old bundle to remove status
      if (!settingDev && oldBundle) {
        const patchOld = { ...oldBundle, [statusKey]: false }
        undoOldBundle = dispatch(
          bundlesQueries.util.updateQueryData('listBundles', { archived: true }, (draft) => {
            const index = draft.bundles?.findIndex((bundle) => bundle.name === oldBundle.name) ?? -1
            if (draft.bundles && index >= 0) draft.bundles[index] = patchOld
          }),
        ).undo
      }

      await updateBundle(
        withPatch({ bundleName: name, bundlePatchModel: { [statusKey]: true } }, patch),
      ).unwrap()
    } catch (error) {
      toast.error(`Error setting bundle ${name} as ${copySettingsBundle.env}`)
      undoOldBundle?.()
      throw error
    }
  }

  const handleCopySettingsFrom = (bundle: BundleModel) => {
    const status = bundle.isProduction ? 'production' : bundle.isStaging ? 'staging' : 'dev'
    setCopySettingsBundle({
      bundle: bundle,
      env: status,
    })
  }

  let uploadHeader = ''
  switch (uploadOpen) {
    case 'addon':
      uploadHeader = 'Upload addons'
      break
    case 'installer':
      uploadHeader = 'Upload launcher'
      break
    case 'package':
      uploadHeader = 'Upload dependency package'
      break
    default:
      break
  }

  const listMenuItems: TableListHeaderItem[] = [
    {
      id: 'archived',
      label: 'Show archived',
      icon: 'inventory_2',
      onClick: () => setShowArchived(!showArchived),
      selected: showArchived,
      active: showArchived,
      isPinned: true,
      buttonProps: { tooltip: showArchived ? 'Hide archived' : 'Show archived' },
    },
    {
      id: 'project',
      label: 'Show project bundles',
      icon: 'deployed_code',
      onClick: () => setShowProject(!showProject),
      selected: showProject,
      active: showProject,
      isPinned: true,
      buttonProps: { tooltip: showProject ? 'Hide project bundles' : 'Show project bundles' },
    },
  ]

  // SHORTCUTS
  const shortcuts = [
    {
      key: 'n',
      action: () => handleNewBundleStart(),
    },
    {
      key: 'a',
      action: () => setUploadOpen('addon'),
    },
    {
      key: 'l',
      action: () => setUploadOpen('installer'),
    },
    {
      key: 'p',
      action: () => setUploadOpen('package'),
    },
    {
      key: 'D',
      action: () => handleDuplicateBundle(selectedBundles[0]),
      disabled: selectedBundles.length !== 1 && !newBundleOpen,
    },
  ]

  const {
    sections: addonSections,
    context: sectionContext,
    pending: sectionsPending,
  } = useBundlesSections(bundleList, selectedBundles, handleBundleSelect)
  const sections = (
    <BundlesSections sections={addonSections} context={sectionContext} pending={sectionsPending} />
  )

  const prodBundle = useMemo(() => bundlesData.find((b) => b.isProduction), [bundlesData])
  const stageBundle = useMemo(() => bundlesData.find((b) => b.isStaging), [bundlesData])

  return (
    <>
      <Shortcuts
        shortcuts={shortcuts}
        deps={[selectedBundles, newBundleOpen, prodBundle, stageBundle]}
      />
      <AddonDialog
        uploadOpen={uploadOpen}
        setUploadOpen={setUploadOpen}
        uploadHeader={uploadHeader}
        manager={uploadOpen === 'installer' || uploadOpen === 'package' ? uploadOpen : null}
      />
      <CopyBundleSettingsDialog
        bundle={copySettingsBundle.bundle}
        previousBundle={copySettingsBundle.previous}
        envTarget={copySettingsBundle.env}
        devMode={isDeveloper}
        onCancel={closeCopySettings}
        onFinish={closeCopySettings}
        onSetTag={copySettingsBundle.pendingChange ? handleConfirmTagChange : undefined}
      />
      <main>
        <Splitter style={{ width: '100%' }} stateStorage="local" stateKey="bundles-splitter">
          <SplitterPanel style={{ minWidth: 200, width: 400, maxWidth: 800, zIndex: 10 }} size={30}>
            <Section style={{ height: '100%' }}>
              <Styled.MainToolbar>
                <Button
                  icon="add"
                  onClick={handleNewBundleStart}
                  data-tooltip="Add new bundle"
                  data-shortcut="N"
                >
                  <span>Add bundle</span>
                </Button>
                <Button
                  icon="upload"
                  onClick={() => setUploadOpen('addon')}
                  data-tooltip="Upload addon zip files"
                  data-shortcut="A"
                >
                  <span className="large">Upload addons</span>
                  <span className="small">Addons</span>
                </Button>
                <Button
                  icon="upload"
                  onClick={() => setUploadOpen('installer')}
                  data-tooltip="Upload launchers for download"
                  data-shortcut="L"
                >
                  <span className="large">Upload launcher</span>
                  <span className="small">Launcher</span>
                </Button>
                <Button
                  icon="upload"
                  onClick={() => setUploadOpen('package')}
                  data-tooltip="Upload dependency packages"
                  data-shortcut="P"
                >
                  <span className="large">Upload dependency package</span>
                  <span className="small">Package</span>
                </Button>
              </Styled.MainToolbar>
              <BundleList
                selectedBundles={selectedBundles}
                onBundleSelect={handleBundleSelect}
                bundleList={bundleList}
                isLoading={isLoading}
                onDuplicate={handleDuplicateBundle}
                toggleBundleStatus={toggleBundleStatus}
                errorMessage={
                  !isFetching &&
                  isError &&
                  (getRequestErrorString(error) || 'Unable to load bundles')
                }
                developerMode={isDeveloper}
                onCopySettings={handleCopySettingsFrom}
                menuItems={listMenuItems}
              />
            </Section>
          </SplitterPanel>
          <SplitterPanel size={70} style={{ overflow: 'hidden' }}>
            <AddonSearchProvider addons={addons as Addon[]}>
              <Section style={{ height: '100%' }}>
                {isLoadingAddons || isLoadingInstallers ? (
                  <BundleFormLoading />
                ) : newBundleOpen ? (
                  <NewBundle
                    initBundle={newBundleOpen}
                    onSave={handleNewBundleEnd}
                    installers={installerVersions}
                    developerMode={developerMode}
                    isDeveloper={isDeveloper}
                  />
                ) : (
                  !!bundlesData.length &&
                  (bundlesData.length === 1 && bundlesData[0].isDev ? (
                    <NewBundle
                      initBundle={bundlesData[0]}
                      installers={installerVersions}
                      isDev
                      sections={sections}
                    />
                  ) : (
                    <BundleDetail
                      selectedBundles={bundlesData}
                      onDuplicate={handleDuplicateBundle}
                      installers={installerVersions}
                      toggleBundleStatus={toggleBundleStatus}
                      sections={sections}
                    />
                  ))
                )}
              </Section>
            </AddonSearchProvider>
          </SplitterPanel>
        </Splitter>
      </main>
    </>
  )
}

export default Bundles
