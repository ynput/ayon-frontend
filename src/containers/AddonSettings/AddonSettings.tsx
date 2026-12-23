import { useState, useMemo, useRef, type ComponentType, type MouseEvent } from 'react'
import { toast } from 'react-toastify'

import { useCreateContextMenu, type ContextMenuItemType } from '@shared/containers/ContextMenu'

import {
  Button,
  Spacer,
  Section,
  Panel,
  Toolbar,
  ScrollPanel,
  SaveButton,
} from '@ynput/ayon-react-components'
import { Splitter, SplitterPanel } from '@shared/components/Splitter'

import SettingsAddonList, { type Addon } from '@containers/AddonSettings/SettingsAddonList'
import SiteList from '@containers/SiteList'
import AddonSettingsPanel from './AddonSettingsPanel'
import SettingsChangesTable from './SettingsChangesTable'
import CopyBundleSettingsButton from './CopyBundleSettingsButton'
import VariantSelector from './VariantSelector'
import BundlesSelector, { type BundleIdentifier } from './BundlesSelector'
import CopySettingsDialog from '@containers/CopySettings/CopySettingsDialog'
import RawSettingsDialog from '@containers/RawSettingsDialog'

import {
  useSetAddonSettingsMutation,
  useDeleteAddonSettingsMutation,
  useModifyAddonOverrideMutation,
  useGetAddonSettingsListQuery,
} from '@queries/addonSettings'

import { useListBundlesQuery, type AddonSettingsItemModel } from '@shared/api'
import { useAppSelector } from '@state/store'
import type {
  AddonSettingsAddon,
  AddonSettingsChanges,
  AddonSettingsMenu,
  AddonSettingsMenuItem,
} from '@ynput/ayon-addon'
import { confirmDialog } from '@shared/components/ConfirmDialog'

import { getValueByPath, setValueByPath, sameKeysStructure, compareObjects } from './utils'
import arrayEquals from '@helpers/arrayEquals'
import { cloneDeep } from 'lodash'
import { usePaste } from '@context'
import styled from 'styled-components'

import SettingsListHeader from './SettingsListHeader'
import EmptyPlaceholder from '@shared/components/EmptyPlaceholder'
import ayonClient from '@/ayon'
import { attachLabels } from './searchTools'
import { matchesFilterKeys } from '@containers/SettingsEditor/FormTemplates/searchMatcher'
import useUserProjectPermissions from '@hooks/useUserProjectPermissions'
import LoadingPage from '@pages/LoadingPage'
import PerProjectBundleConfig, {
  FROZEN_BUNDLE_ICON,
} from '../../components/PerProjectBundleConfig/PerProjectBundleConfig'
import { projectBundleFromName } from '../../components/PerProjectBundleConfig/PerProjectBundleConfigHelpers'
import { useSessionStorage, readSessionStorage, writeSessionStorage } from '@shared/hooks'
import { SETTINGS_VARIANT_KEY } from './settingsVariant'
import { InfoMessage } from '@shared/components'
import {
  AddonSettingsSections,
  AddonSettingsSidePanel,
  useAddonSettingsSlots,
} from './AddonSettingsSlots'
import { useUnsavedChangesPrompt } from './useUnsavedChangesPrompt'

/*
 * key is {addonName}|{addonVersion}|{variant}|{siteId}|{projectKey}
 * if project name or siteid is N/a, use _ instead
 */

const StyledScrollPanel = styled(ScrollPanel)`
  > div {
    padding-right: 8px;
  }
`

const StyledEmptyPlaceholder = styled(EmptyPlaceholder)`
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  height: 100%;
  widows: 100%;
`

type SettingsPath = string[]
// the settings of an addon: their shape is the addon's
type SettingsData = Record<string, any>
type Paths = Record<string, SettingsPath[]>

interface Selection {
  addonName: string
  addonVersion?: string
  addonString: string
  siteId?: string | null
  path: SettingsPath
  fieldId: string
}

interface FocusTarget {
  addonName: string
  addonVersion?: string
  siteId?: string
  path?: SettingsPath
  scrollToSetting?: boolean
}

interface ChangeTarget extends FocusTarget {
  addonVersion: string
  variant: string
  projectKey: string
  path: SettingsPath
}

type StoredBundle = BundleIdentifier & { variant: string }

// a setting whose changed state changed
interface PathChange {
  path?: SettingsPath
  isChanged: boolean
}

// by addon name, the ids of the settings a search found
type FilterKeys = Record<string, string[]>

interface SettingsPanelProps {
  addon: Addon
  localData?: SettingsData
  changedKeys?: SettingsPath[]
  projectName?: string | null
  searchText: string
  filterKeys: FilterKeys
  siteId?: string | null
  onChange: (data: SettingsData) => void
  onLoad: (data: SettingsData) => void
  onSetChangedKeys: (data: PathChange[]) => void
  onSelect: (selection: Selection | null) => void
  updateAddonSchema: (addonName: string, schema: SettingsData) => void
  currentSelection: Selection | null
  scrollRequest: number
  includeStudioScope?: boolean
  // what the form's templates read
  context: Record<string, unknown>
}

// still javascript: the inferred types of its default props take no arguments
const SettingsPanel = AddonSettingsPanel as unknown as ComponentType<SettingsPanelProps>

const isChildPath = (childPath: SettingsPath, parentPath: SettingsPath) => {
  if (childPath.length < parentPath.length) return false
  for (let i = 0; i < parentPath.length; i++) {
    if (childPath[i] !== parentPath[i]) return false
  }
  return true
}

// an addon as the slots get it (@ynput/ayon-addon AddonSettingsAddon)
const toSlotAddon = ({ name, version, variant, title }: Addon): AddonSettingsAddon => ({
  name,
  version,
  variant,
  title: title || name,
})

interface AddonSettingsProps {
  // without it the studio settings show
  projectName?: string
  showSites?: boolean
  bypassPermissions?: boolean
}

const AddonSettings = ({
  projectName,
  showSites = false,
  bypassPermissions = false,
}: AddonSettingsProps) => {
  const isUser = useAppSelector((state) => state.user.data.isUser)
  //const navigate = useNavigate()
  const user = useAppSelector((state) => state.user)
  const developerMode = useMemo(() => user?.attrib?.developerMode, [JSON.stringify(user?.attrib)])
  const isDeveloper = user?.data?.isDeveloper
  const userName = useAppSelector((state) => state.user.name)

  const [showHelp, setShowHelp] = useState(false)
  const [selectedAddons, setSelectedAddons] = useState<Addon[]>([])
  const [originalData, setOriginalData] = useState<Record<string, SettingsData>>({})
  const [localData, setLocalData] = useState<Record<string, SettingsData>>({})
  const [changedKeys, setChangedKeys] = useState<Paths>({})
  const [unpinnedKeys, setUnpinnedKeys] = useState<Paths>({})
  const [currentSelection, setCurrentSelection] = useState<Selection | null>(null)
  // bumped by the changes panel, so the editor scrolls even to the setting already selected
  const [scrollRequest, setScrollRequest] = useState(0)
  const [selectedSites, setSelectedSites] = useState<string[]>([])

  const siteId = showSites ? selectedSites[0] || '_' : undefined

  const { data: { bundles = [] } = {} } = useListBundlesQuery({ archived: false })

  // kept per browser tab; toggling developer mode sets it (setSettingsVariantForDeveloperMode)
  const [storedBundle, setSelectedBundle] = useSessionStorage<StoredBundle>(SETTINGS_VARIANT_KEY, {
    variant: developerMode ? 'dev' : 'production',
    bundleName: null,
    projectBundleName: undefined,
  })

  const [loadedBundleName, setLoadedBundleName] = useState<string | null>('????')

  const [addonSchemas, setAddonSchemas] = useState<Record<string, SettingsData>>({})
  // keys of the addons whose settings the editor has loaded
  const [loadedKeys, setLoadedKeys] = useState(() => new Set<string>())

  const [showCopySettings, setShowCopySettings] = useState(false)
  const [showRawEdit, setShowRawEdit] = useState(false)
  const [searchText, setSearchText] = useState('')
  const [filterKeys, setFilterKeys] = useState<FilterKeys>({})
  const [searchTree, setSearchTree] = useState<Record<string, SettingsData>>({})

  const [setAddonSettings, { isLoading: setAddonSettingsUpdating }] = useSetAddonSettingsMutation()
  const [deleteAddonSettings] = useDeleteAddonSettingsMutation()
  const [modifyAddonOverride] = useModifyAddonOverrideMutation()

  const { requestPaste } = usePaste()

  const { isLoading, permissions: userPermissions } = useUserProjectPermissions(isUser)

  const projectKey = projectName || '_'

  const onAddonFocus = ({
    addonName,
    addonVersion,
    siteId,
    path,
    scrollToSetting,
  }: FocusTarget) => {
    if (scrollToSetting) setScrollRequest((request) => request + 1)

    if (!path?.length) {
      setCurrentSelection(null)
      return
    }

    const fieldId = path.length ? `root_${path.join('_')}` : 'root'
    const addonString = `${addonName}@${addonVersion}`

    setCurrentSelection({
      addonName,
      addonVersion,
      addonString,
      siteId,
      path,
      fieldId,
    })
  }

  // from the changes panel
  const onFocusChange = (target: ChangeTarget) => {
    // changes survive a variant switch, the editor only shows the current one
    if (target.variant !== selectedBundle.variant || target.projectKey !== projectKey) {
      toast.info('This change belongs to another variant or project')
      return
    }

    // a changed group opens too: a section opens by itself only for a setting below it
    const panelId = ['root', ...target.path].join('_')
    const expanded = readSessionStorage<string[]>('expanded-settings-keys', [])
    if (!expanded.includes(panelId))
      writeSessionStorage('expanded-settings-keys', [...expanded, panelId])

    // an addon that is not open is added next to the open ones
    if (!selectedAddons.some((addon) => addon.name === target.addonName)) {
      const addon = addonList?.addons.find(
        (a: AddonSettingsItemModel) =>
          a.name === target.addonName && a.version === target.addonVersion,
      )
      if (!addon) return
      // the same shape the addon list selects
      const key = `${addon.name}|${addon.version}|${target.variant}|_|${target.projectKey}`
      onSelectAddon([...selectedAddons, { ...addon, variant: target.variant, key }])
    }
    // after onSelectAddon, which clears the selection
    onAddonFocus({ ...target, scrollToSetting: true })
  }

  const devBundles = useMemo(() => {
    return bundles.filter((bundle) => bundle.isDev && bundle.activeUser === userName)
  }, [bundles, userName])

  // 'dev' is the user's dev bundle; a dev bundle falls back to production for non-developers
  const selectedBundle = useMemo((): StoredBundle => {
    const production = { variant: 'production', bundleName: null, projectBundleName: undefined }
    if (!isDeveloper && !['production', 'staging'].includes(storedBundle.variant)) {
      return production
    }
    if (storedBundle.variant === 'dev') {
      const devBundle = devBundles[0]
      return devBundle
        ? { variant: devBundle.name, bundleName: devBundle.name, projectBundleName: undefined }
        : production
    }
    return storedBundle
  }, [storedBundle, devBundles, isDeveloper])

  // same args as SettingsAddonList, so both read one cached request
  const { data: addonList } = useGetAddonSettingsListQuery({
    projectName,
    variant: selectedBundle.variant,
    bundleName: selectedBundle.bundleName,
    projectBundleName: selectedBundle.projectBundleName ?? null,
  })

  const shownAddons = useMemo(
    () => selectedAddons.filter((addon) => !addon.isBroken).reverse(),
    [selectedAddons],
  )
  // what addons add to the editor; site settings have none
  const addonSlots = useAddonSettingsSlots(showSites, shownAddons.length > 0)

  // what the addons' sections and tabs read and changes of the editor, through functions that never change
  const editor = useRef<{
    addons: Addon[]
    projectKey: string
    localData: Record<string, SettingsData>
    changedKeys: Paths
    unpinnedKeys: Paths
    onRevertChange: (keysToRevert: Paths) => void
  }>({
    addons: [],
    projectKey,
    localData,
    changedKeys,
    unpinnedKeys,
    onRevertChange: () => {},
  })
  const settingMenus = useRef(new Set<AddonSettingsMenu>())
  const [slotActions] = useState(() => {
    const keyOf = (addonName: string) => {
      const addon = editor.current.addons.find((a) => a.name === addonName)
      return (
        addon && `${addon.name}|${addon.version}|${addon.variant}|_|${editor.current.projectKey}`
      )
    }
    // the editor keeps no entry for an addon without changes
    const setFor = (key: string, value: SettingsPath[]) => (state: Paths) => {
      const next = { ...state, [key]: value }
      if (!value.length) delete next[key]
      return next
    }
    return {
      focusSetting: (addonName: string, path: SettingsPath) => {
        const addon = editor.current.addons.find((a) => a.name === addonName)
        if (!addon) return
        setCurrentSelection({
          addonName,
          addonVersion: addon.version,
          addonString: `${addonName}@${addon.version}`,
          path,
          fieldId: ['root', ...path].join('_'),
        })
      },
      getChanges: (addonName: string): AddonSettingsChanges => {
        const key = keyOf(addonName)
        const { localData, changedKeys, unpinnedKeys } = editor.current
        return {
          data: key ? localData[key] : undefined,
          changed: (key && changedKeys[key]) || [],
          unpinned: (key && unpinnedKeys[key]) || [],
        }
      },
      setChanges: (addonName: string, { data, changed, unpinned }: AddonSettingsChanges) => {
        const key = keyOf(addonName)
        if (!key) return
        // without data the panel loads the settings again
        setLocalData((localData) => ({ ...localData, [key]: data as SettingsData }))
        setChangedKeys(setFor(key, changed))
        setUnpinnedKeys(setFor(key, unpinned))
      },
      revertChange: (addonName: string, path: SettingsPath) => {
        const key = keyOf(addonName)
        if (key) editor.current.onRevertChange({ [key]: [path] })
      },
      formSelector: (addonName: string) => `[data-addon-settings="${CSS.escape(addonName)}"]`,
      addSettingMenu: (menu: AddonSettingsMenu) => {
        settingMenus.current.add(menu)
        return () => {
          settingMenus.current.delete(menu)
        }
      },
    }
  })
  // an addon's broken menu leaves the editor's own items
  const getSettingMenuItems = (addonName: string, path: SettingsPath) =>
    [...settingMenus.current].flatMap((menu): AddonSettingsMenuItem[] => {
      try {
        return menu(addonName, path)
      } catch (error) {
        console.error(error)
        return []
      }
    })

  const onSettingsLoad = (
    addonName: string,
    addonVersion: string,
    variant: string,
    siteId: string,
    data: SettingsData,
  ) => {
    const key = `${addonName}|${addonVersion}|${variant}|${siteId}|${projectKey}`
    setLoadedKeys((loaded) => (loaded.has(key) ? loaded : new Set(loaded).add(key)))
    if (key in originalData) return
    setOriginalData((localData) => {
      localData[key] = data
      return { ...localData }
    })
  }

  const onSettingsChange = (
    addonName: string,
    addonVersion: string,
    variant: string,
    siteId: string,
    data: SettingsData,
  ) => {
    const key = `${addonName}|${addonVersion}|${variant}|${siteId}|${projectKey}`

    setLocalData((localData) => {
      localData[key] = data
      return { ...localData }
    })
  }

  const updateChangedKeys = (
    addonName: string,
    addonVersion: string,
    variant: string,
    siteId: string,
    data: PathChange[],
  ) => {
    if (data.length === 0) return
    if (data.length === 1 && !data[0].path?.length) return

    setChangedKeys((changedKeys) => {
      const key = `${addonName}|${addonVersion}|${variant}|${siteId}|${projectKey}`
      const keyData = changedKeys[key] || []

      for (const { path = [], isChanged } of data) {
        const index = keyData.findIndex((keyItem) => arrayEquals(keyItem, path))
        if (index === -1 && isChanged) {
          keyData.push(path)
        } else if (index > -1 && !isChanged) {
          keyData.splice(index, 1)
        }
      }

      if (!keyData.length) {
        delete changedKeys[key]
        return { ...changedKeys }
      }

      return { ...changedKeys, [key]: keyData }
    })
  }

  const reloadAddons = (keys: string[]) => {
    setLocalData((localData) => {
      const newData: Record<string, SettingsData> = {}
      for (const key in localData) {
        if (keys.includes(key)) {
          continue
        }
        newData[key] = localData[key]
      }
      return newData
    })
  }

  const onSave = async () => {
    const updatedKeys: string[] = []
    let allOk = true

    for (const key in changedKeys) {
      if (!changedKeys[key]?.length) continue
      const [addonName, addonVersion, variant, siteId, projectName] = key.split('|')

      const payloadData = {
        ...localData[key],
        __pinned_fields__: changedKeys[key],
        __unpinned_fields__: unpinnedKeys[key] || [],
      }

      try {
        const payload = {
          addonName,
          addonVersion,
          projectName,
          siteId,
          variant,
          data: payloadData,
        }
        await setAddonSettings(payload).unwrap()

        updatedKeys.push(key)
      } catch (error: any) {
        allOk = false
        const e = error?.data || error
        toast.error(
          <>
            <strong>Unable to save {variant} settings</strong>
            <br />
            {addonName} {addonVersion}
            <br />
            {e.detail}
            {e.errors?.length > 0 && (
              <ul>
                {e.errors.map((error: { loc: (string | number)[]; msg: string }, i: number) => (
                  <li key={i}>
                    {error.loc.join('/')}: {error.msg}
                  </li>
                ))}
              </ul>
            )}
          </>,
        )
      }
    } // for key in localData

    setChangedKeys((overrides) => {
      const newOverrides: Paths = {}
      for (const key in overrides) {
        if (updatedKeys.includes(key)) continue
        newOverrides[key] = overrides[key]
      }
      return newOverrides
    })

    setUnpinnedKeys({})

    // what was saved is the new baseline that reverting a change goes back to: dropped here, the
    // reload stores it again (onSettingsLoad)
    setOriginalData((data) => {
      const next = { ...data }
      for (const key of updatedKeys) delete next[key]
      return next
    })
    reloadAddons(updatedKeys)

    if (allOk) {
      toast.success('Settings saved')
    }
  } // onSave

  const onRevertAllChanges = () => {
    const keys = Object.keys(changedKeys)
    setChangedKeys({})
    setUnpinnedKeys({})
    reloadAddons(keys)
  } // end of onDismissChanges

  const onClearAllChanges = () =>
    confirmDialog({
      header: 'Clear all changes',
      message: <p>All unsaved changes will be lost. Are you sure you want to proceed?</p>,
      accept: onRevertAllChanges,
      reject: () => {},
    })

  const onRevertChange = (keysToRevert: Paths) => {
    // keys to revert is a dict {addonKey: [ [path, to, change1], [path, to, change2] ]}
    for (const addonKey in keysToRevert) {
      for (const path of keysToRevert[addonKey]) {
        setLocalData((localData) => {
          const returnValue = getValueByPath(originalData[addonKey], path)
          console.log('REVERT ', path, 'TO', returnValue)
          try {
            localData[addonKey] = setValueByPath(localData[addonKey], path, returnValue)
          } catch (e) {
            console.error(e)
          }
          return { ...localData }
        }) // setLocalData
        setChangedKeys((changedKeys) => {
          const addonChanges = changedKeys[addonKey] || []
          // delete the path from the list of changed keys
          // also delete all children of this path

          for (const index in addonChanges) {
            if (isChildPath(addonChanges[index], path)) {
              addonChanges.splice(Number(index), 1)
            }
          }

          if (!addonChanges.length) {
            delete changedKeys[addonKey]
            return { ...changedKeys }
          }

          return { ...changedKeys, [addonKey]: addonChanges }
        }) // setChangedKeys

        setUnpinnedKeys((unpinnedKeys) => {
          const addonChanges = unpinnedKeys[addonKey] || []
          // delete the path from the list of changed keys
          // also delete all children of this path

          for (const index in addonChanges) {
            if (isChildPath(addonChanges[index], path)) {
              addonChanges.splice(Number(index), 1)
            }
          }

          if (!addonChanges.length) {
            delete unpinnedKeys[addonKey]
            return { ...unpinnedKeys }
          }

          return { ...unpinnedKeys, [addonKey]: addonChanges }
        }) // setUnpinnedKeys
      }
    }
  }

  //
  // Context menu actions
  //

  const onRemoveOverride = async (addon: Addon, siteId: string, path: SettingsPath) => {
    // Remove a single override for this addon (within current project and variant)
    // path is an array of strings

    // TODO: Use this to staged unpin.
    // It is not used now because we don't have an information about the original value
    //
    // const key = `${addon.name}|${addon.version}|${addon.variant}|${siteId || '_'}|${projectKey}`
    //
    // setChangedKeys((changedKeys) => {
    //   const keyData = changedKeys[key] || []
    //
    //   const index = keyData.findIndex((keyItem) => arrayEquals(keyItem, path))
    //   if (index === -1) {
    //     keyData.push(path)
    //   }
    //   return { ...changedKeys, [key]: keyData }
    // })
    //
    // setUnpinnedKeys((unpinnedKeys) => {
    //   const keyData = unpinnedKeys[key] || []
    //
    //   const index = keyData.findIndex((keyItem) => arrayEquals(keyItem, path))
    //   if (index === -1) {
    //     keyData.push(path)
    //   }
    //
    //   return { ...unpinnedKeys, [key]: keyData }
    // })
    //

    const message = (
      <>
        <p>This action will instantly remove the selected override.</p>
        <p>Are you sure you want to continue?</p>
      </>
    )

    const executeRemove = async () => {
      try {
        await modifyAddonOverride({
          addonName: addon.name,
          addonVersion: addon.version,
          projectName: projectKey,
          siteId,
          path,
          variant: addon.variant,
          action: 'delete',
        }).unwrap()
      } catch {
        toast.error(`Unable to remove ${addon.variant} override of ${addon.name} ${addon.version} `)
        return
      }

      toast.success('Override removed')
      reloadAddons([
        `${addon.name}|${addon.version}|${addon.variant}|${siteId || '_'}|${projectKey}`,
      ])
    }

    confirmDialog({
      header: 'Remove selected override',
      message,
      accept: executeRemove,
      reject: () => {},
    })
  }

  const onRemoveAllOverrides = async (addon: Addon, siteId: string) => {
    // Remove all overrides for this addon (within current project and variant)
    const message = (
      <>
        <p>This action will instantly remove all overrides for this addon.</p>
        <p>Are you sure you want to proceed?</p>
      </>
    )

    const executeRemove = async () => {
      try {
        await deleteAddonSettings({
          addonName: addon.name,
          addonVersion: addon.version,
          projectName: projectKey,
          variant: addon.variant,
          siteId,
        }).unwrap()
      } catch {
        toast.error(`Unable to remove overrides of ${addon.name} ${addon.version} `)
        return
      }
      toast.success('Overrides removed')
      reloadAddons([
        `${addon.name}|${addon.version}|${addon.variant}|${siteId || '_'}|${projectKey}`,
      ])
    }

    confirmDialog({
      header: 'Remove all overrides',
      message,
      accept: executeRemove,
      reject: () => {},
    })
  }

  const onPinOverride = async (addon: Addon, siteId: string, path: SettingsPath) => {
    const message = (
      <>
        <p>This action will instantly pin the current value as an override. </p>
        <p>Are you sure you want to proceed?</p>
      </>
    )

    const executePin = async () => {
      try {
        await modifyAddonOverride({
          addonName: addon.name,
          addonVersion: addon.version,
          projectName: projectKey,
          siteId,
          path,
          variant: addon.variant,
          action: 'pin',
        }).unwrap()
      } catch {
        toast.error(`Unable to pin override of ${addon.name} ${addon.version} `)
        return
      }
      toast.success('Override pinned')
      reloadAddons([
        `${addon.name}|${addon.version}|${addon.variant}|${siteId || '_'}|${projectKey}`,
      ])
    }

    confirmDialog({
      header: 'Pin override',
      message,
      accept: executePin,
      reject: () => {},
    })
  }

  const pushValueToPath = (
    addon: Addon,
    siteId: string,
    path: SettingsPath,
    value: SettingsData,
  ) => {
    // Push a value to a given path of the settings
    // Validate that the value is compatible with the existing value

    const key = `${addon.name}|${addon.version}|${addon.variant}|${siteId || '_'}|${
      projectKey || '_'
    }`
    const allData = localData[key]
    if (!allData) {
      toast.error('No data to paste')
      return
    }
    const oldValue = path.length === 0 ? allData : getValueByPath(allData, path)
    if (oldValue === undefined) {
      toast.error('No data to paste')
      return
    }

    if (!sameKeysStructure(oldValue, value)) {
      toast.error('Incompatible data structure')
      // console.log('Old value', oldValue)
      // console.log('New value', value)
      return
    }

    const newData = { ...localData }

    const currentAddonData = cloneDeep(localData[key])
    if (path.length === 0) {
      newData[key] = value
    } else {
      newData[key] = setValueByPath(currentAddonData, path, value)
    }

    const newChangedKeys = { ...changedKeys }
    const no = compareObjects(localData[key], newData[key])
    newChangedKeys[key] = no

    setChangedKeys(newChangedKeys)
    setLocalData(newData)
  }

  const onPasteValue = async (addon: Addon, siteId: string, path: SettingsPath) => {
    const pastedContent = await requestPaste()
    if (!pastedContent) {
      toast.error('No content to paste')
      return
    }
    let value
    try {
      value = JSON.parse(pastedContent)
    } catch {
      toast.error('Invalid JSON')
      return
    }
    pushValueToPath(addon, siteId, path, value)
  } // paste

  // Addon list context menu

  const [addonListContextMenu] = useCreateContextMenu([])
  const showAddonListContextMenu = (e: { originalEvent: MouseEvent; data: Addon }) => {
    if (!e.data?.name) return
    const isSelected = selectedAddons.some((addon) => addon.name === e.data.name)
    const targetAddons = isSelected ? selectedAddons : [e.data]
    // the dialogs act on the selected addons, so an action selects a right-clicked addon first
    const withSelection = (open: () => void) => () => {
      if (!isSelected) onSelectAddon(targetAddons)
      open()
    }
    const menuItems: ContextMenuItemType[] = [
      {
        label: 'Copy settings from...',
        command: withSelection(() => setShowCopySettings(true)),
      },
    ]
    if (user?.data?.isAdmin) {
      menuItems.push({
        label: 'Low-level editor',
        command: withSelection(() => setShowRawEdit(true)),
        disabled: targetAddons.length !== 1,
      })
    }
    addonListContextMenu(e.originalEvent, menuItems)
  }

  //
  // RENDER
  //

  const canCommit = useMemo(() => Object.keys(changedKeys).length > 0, [changedKeys])
  // leaving with unsaved changes asks first; staying shows them in the side panel
  const [revealChanges, setRevealChanges] = useState(0)
  useUnsavedChangesPrompt(canCommit, () => setRevealChanges((n) => n + 1))

  editor.current = {
    addons: shownAddons,
    projectKey,
    localData,
    changedKeys,
    unpinnedKeys,
    onRevertChange,
  }
  const slotAddons = useMemo(() => shownAddons.map(toSlotAddon), [shownAddons])
  // a new object on every click, also of the same setting, so a slot can react to the click
  const selectedSetting = useMemo(
    () =>
      currentSelection?.path?.length
        ? { addonName: currentSelection.addonString.split('@')[0], path: currentSelection.path }
        : null,
    [currentSelection],
  )
  // a new object only when the paths change: the editor replaces changedKeys on every edit
  const changedPathsJson = JSON.stringify(
    Object.fromEntries(
      shownAddons
        .map((addon) => [
          addon.name,
          changedKeys[`${addon.name}|${addon.version}|${addon.variant}|_|${projectKey}`],
        ])
        .filter(([, paths]) => paths?.length),
    ),
  )
  const changedPaths = useMemo(() => JSON.parse(changedPathsJson), [changedPathsJson])
  const settingsLoading = shownAddons.some(
    (addon) => !loadedKeys.has(`${addon.name}|${addon.version}|${addon.variant}|_|${projectKey}`),
  )
  const slotContext = useMemo(
    () => ({
      ...slotActions,
      addons: slotAddons,
      projectName: projectName || null,
      schemas: addonSchemas,
      selected: selectedSetting,
      hasChanges: canCommit,
      isLoading: settingsLoading,
      changedPaths,
    }),
    [
      slotActions,
      slotAddons,
      projectName,
      addonSchemas,
      selectedSetting,
      canCommit,
      settingsLoading,
      changedPaths,
    ],
  )

  const changesTable = (
    <SettingsChangesTable
      changes={changedKeys}
      unpins={unpinnedKeys}
      onRevert={onRevertChange}
      onFocus={onFocusChange}
    />
  )

  const addonListHeader = useMemo(() => {
    // site settings do not have variants
    if (showSites) return

    return (
      <>
        <Toolbar>
          <VariantSelector
            variant={selectedBundle.variant}
            setVariant={(v) => setSelectedBundle({ variant: v, bundleName: null })}
            showDev
            // the project settings' per-project bundle button
            extraWidth={projectName ? 38 : 0}
          />
          <Spacer />
          {projectName && (
            <PerProjectBundleConfig
              projectName={projectName}
              variant={selectedBundle.variant}
              isPerProjectBundle={!!projectBundleFromName(loadedBundleName ?? undefined)}
            />
          )}
          <CopyBundleSettingsButton
            bundleName={loadedBundleName}
            variant={selectedBundle.variant}
            disabled={canCommit}
            localData={localData}
            changedKeys={changedKeys}
            setLocalData={setLocalData}
            setChangedKeys={setChangedKeys}
            setUnpinnedKeys={setUnpinnedKeys}
            originalData={originalData}
            setOriginalData={setOriginalData}
            projectName={projectName}
            siteId={undefined}
            pt={undefined}
          />
        </Toolbar>
        {projectName ? (
          <BundlesSelector
            selected={{ projectBundleName: loadedBundleName ?? undefined }}
            disabled
          />
        ) : (
          <BundlesSelector
            selected={selectedBundle}
            onChange={(bundle) => setSelectedBundle({ ...selectedBundle, ...bundle })}
          />
        )}
      </>
    )
  }, [selectedBundle, changedKeys, loadedBundleName, projectName, developerMode])

  const commitToolbar = useMemo(
    () => (
      <>
        <Button
          label="Clear all"
          icon="delete"
          onClick={onClearAllChanges}
          disabled={!canCommit}
          data-tooltip="Clear all changes"
          style={{ flexShrink: 0 }}
        />
        <SaveButton
          label="Save changes"
          style={{ flexShrink: 0 }}
          disabled={
            (!bypassPermissions && !userPermissions.canEditSettings(projectName ?? '')) ||
            !canCommit
          }
          data-tooltip={
            !bypassPermissions && !userPermissions.canEditSettings(projectName ?? '')
              ? "You don't have edit permissions"
              : undefined
          }
          onClick={onSave}
          active={canCommit}
          saving={setAddonSettingsUpdating}
        />
      </>
    ),
    [onClearAllChanges, onSave, canCommit],
  )

  const onSelectAddon = (newSelection: Addon[]) => {
    // Open the root section of a newly picked addon, so its settings show without another click.
    // The root panel id is the same for every addon.
    if (newSelection.some((a) => !selectedAddons.find((s) => s.name === a.name))) {
      const expanded = readSessionStorage<string[]>('expanded-settings-keys', [])
      if (!expanded.includes('root'))
        writeSessionStorage('expanded-settings-keys', [...expanded, 'root'])
    }
    setSelectedAddons(newSelection)
    setCurrentSelection(null)
  }

  const onUpdateAddonSchema = (addonName: string, schema: SettingsData) => {
    // TODO: Rewrite this to not rely on `settings` in addon settings list
    // as it requires addon list to load the entire payload, which is not optimal
    const settings = selectedAddons.find((el) => el.name == addonName)?.settings || {}
    const hydratedObject = attachLabels(settings, schema, schema)
    setSearchTree((prev) => {
      return {
        ...prev,
        [addonName]: hydratedObject,
      }
    })
    setAddonSchemas((prev) => {
      return {
        ...prev,
        [addonName]: schema,
      }
    })
  }

  if (isLoading) {
    return <LoadingPage />
  }

  if (!bypassPermissions && !userPermissions.canViewSettings(projectName)) {
    return (
      <EmptyPlaceholder
        icon="settings_alert"
        message="You don't have permission to view the addon settings for this project"
      />
    )
  }

  return (
    <Splitter
      layout="horizontal"
      style={{ width: '100%', height: '100%' }}
      stateKey="addon-settings-splitter"
    >
      <SplitterPanel size={22} style={{ display: 'flex', minWidth: 200, maxWidth: 600 }}>
        {/* the variant buttons shorten their labels by its width (VariantSelector) */}
        <Section
          className="standard-rows"
          style={{ minWidth: 0, containerType: 'inline-size', containerName: 'addon-list' }}
        >
          {addonListHeader}
          {showCopySettings && (
            <CopySettingsDialog
              selectedAddons={selectedAddons}
              variant={selectedBundle.variant}
              originalData={originalData}
              setOriginalData={setOriginalData}
              localData={localData}
              setLocalData={setLocalData}
              changedKeys={changedKeys}
              unpinnedKeys={unpinnedKeys}
              setChangedKeys={setChangedKeys}
              setUnpinnedKeys={setUnpinnedKeys}
              projectName={projectName}
              onClose={() => setShowCopySettings(false)}
            />
          )}
          {showRawEdit && (
            <RawSettingsDialog
              addonName={selectedAddons[0].name}
              addonVersion={selectedAddons[0].version}
              variant={selectedBundle.variant}
              reloadAddons={reloadAddons}
              projectName={projectName}
              siteId={siteId}
              onClose={() => {
                setShowRawEdit(false)
              }}
            />
          )}
          <SettingsAddonList
            selectedAddons={selectedAddons}
            setSelectedAddons={onSelectAddon}
            setBundleName={setLoadedBundleName}
            bundleName={selectedBundle.bundleName}
            projectBundleName={selectedBundle.projectBundleName}
            variant={selectedBundle.variant}
            onAddonFocus={onAddonFocus}
            changedAddonKeys={Object.keys(changedKeys || {})}
            projectName={projectName}
            siteSettings={showSites}
            onContextMenu={showAddonListContextMenu}
          />

          {showSites && (
            <SiteList
              value={selectedSites}
              onChange={setSelectedSites}
              style={{ maxHeight: 300 }}
              multiselect={true}
            />
          )}
        </Section>
      </SplitterPanel>
      <SplitterPanel size={58} style={{ display: 'flex', minWidth: 400 }}>
        <Section className={showHelp ? 'settings-help-visible' : undefined}>
          {!!selectedAddons.length && (
            <SettingsListHeader
              addonsData={selectedAddons}
              searchTreeData={searchTree}
              addonSchemas={addonSchemas || {}}
              showHelp={showHelp}
              setShowHelp={setShowHelp}
              searchCallback={(searchText, filterKeys) => {
                if (searchText === undefined) {
                  setSearchText('')
                  setFilterKeys({})
                  return
                }

                setSearchText(searchText)
                setFilterKeys(filterKeys || {})
              }}
            />
          )}
          <AddonSettingsSections sections={addonSlots.sections} context={slotContext} />
          <Section style={{ position: 'relative' }}>
            {showSites && !ayonClient.settings.sites?.length ? (
              <EmptyPlaceholder
                className="muted"
                style={{ zIndex: 1 }}
                icon="computer"
                message="Site settings become available once a launcher registers a site"
              />
            ) : !selectedAddons.some((addon) => !addon.isBroken) ? (
              <EmptyPlaceholder
                style={{ zIndex: 1 }}
                icon={selectedAddons.length ? 'error' : 'settings'}
                message={
                  selectedAddons.length
                    ? 'Settings could not be loaded'
                    : 'Select an addon to edit its settings'
                }
              />
            ) : (
              showSites &&
              !selectedSites.length && (
                <EmptyPlaceholder
                  style={{ zIndex: 1 }}
                  icon="computer"
                  message="Select a site to edit its settings"
                />
              )
            )}
            <StyledScrollPanel className="nopad" style={{ flexGrow: 1 }} id="settings-scroll-panel">
              {shownAddons.length > 0 &&
                !shownAddons.some((addon) =>
                  matchesFilterKeys(searchText, filterKeys, addon.name, 'root'),
                ) && (
                  <StyledEmptyPlaceholder
                    icon="filter_list"
                    message="No settings found for the current search"
                  />
                )}
              {shownAddons.map((addon) => {
                const sites = showSites ? (selectedSites.length ? selectedSites : []) : ['_']

                return sites.map((siteId) => {
                  const key = `${addon.name}|${addon.version}|${addon.variant}|${siteId}|${projectKey}`

                  return (
                    <Panel
                      key={key}
                      style={{ flexGrow: 0 }}
                      className="transparent nopad"
                      data-addon-settings={addon.name}
                    >
                      {addon.isProjectBundle && (
                        <InfoMessage
                          message="The addon settings for this project are frozen to the project bundle.
                            Studio settings are also displayed alongside project-scoped settings."
                          icon={FROZEN_BUNDLE_ICON}
                        />
                      )}
                      <SettingsPanel
                        addon={addon}
                        updateAddonSchema={onUpdateAddonSchema}
                        onChange={(data) =>
                          onSettingsChange(addon.name, addon.version, addon.variant, siteId, data)
                        }
                        onLoad={(data) =>
                          onSettingsLoad(addon.name, addon.version, addon.variant, siteId, data)
                        }
                        onSetChangedKeys={(data) =>
                          updateChangedKeys(addon.name, addon.version, addon.variant, siteId, data)
                        }
                        localData={localData[key]}
                        changedKeys={changedKeys[key]}
                        currentSelection={currentSelection}
                        scrollRequest={scrollRequest}
                        onSelect={setCurrentSelection}
                        projectName={projectName}
                        includeStudioScope={addon.isProjectBundle}
                        siteId={siteId === '_' ? null : siteId}
                        // Needed for rerender, component memoized
                        searchText={searchText}
                        filterKeys={filterKeys}
                        context={{
                          headerProjectName: projectName,
                          headerSiteId: siteId === '_' ? null : siteId,
                          headerVariant: addon.variant,
                          addonName: addon.name,
                          searchText,
                          filterKeys,
                          onRemoveOverride: (path: SettingsPath) =>
                            onRemoveOverride(addon, siteId, path),
                          onPinOverride: (path: SettingsPath) => onPinOverride(addon, siteId, path),
                          onRemoveAllOverrides: () => onRemoveAllOverrides(addon, siteId),
                          onPasteValue: (path: SettingsPath) => onPasteValue(addon, siteId, path),
                          getSettingMenuItems: (path: SettingsPath) =>
                            getSettingMenuItems(addon.name, path),
                          includeStudioScope: !!addon.isProjectBundle,
                        }}
                      />
                    </Panel>
                  )
                })
              })}

              <Spacer />
            </StyledScrollPanel>
          </Section>
        </Section>
      </SplitterPanel>
      <SplitterPanel size={20} style={{ minWidth: 240 }}>
        <Section wrap>
          <AddonSettingsSidePanel
            tabs={addonSlots.tabs}
            context={slotContext}
            hasChanges={canCommit}
            revealChanges={revealChanges}
            toolbar={commitToolbar}
            changes={changesTable}
          />
          {/*}
          <ScrollPanel className="transparent nopad" style={{ flexGrow: 1 }}>
            <pre style={{ whiteSpace: 'pre-wrap' }}>{JSON.stringify(localData, null, 2)}</pre>
          </ScrollPanel>
          */}
        </Section>
      </SplitterPanel>
    </Splitter>
  )
}

export default AddonSettings
