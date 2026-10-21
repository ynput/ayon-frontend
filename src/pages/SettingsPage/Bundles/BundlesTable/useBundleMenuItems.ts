import { useCallback, useMemo } from 'react'
import { toast } from 'react-toastify'
import { upperFirst } from 'lodash'
import { useDeleteBundleMutation, useUpdateBundleMutation } from '@shared/api'
import { confirmDelete } from '@shared/util'
import { getPlatformShortcutKey, KeyMode } from '@shared/util/platform'

export type BundleStatus = 'production' | 'staging' | 'dev'

export type BundleRowData = {
  name: string
  isArchived?: boolean
  isProduction?: boolean
  isStaging?: boolean
  isDev?: boolean
  isProject?: boolean
  activeUser?: string
  [key: string]: any
}

// menu item shape shared by the row context menu (command) and the header menu (onClick)
export type BundleMenuAction = {
  id: string
  label?: string
  icon?: string
  shortcut?: string
  disabled?: boolean
  danger?: boolean
  run?: () => void
}

type UseBundleMenuItemsProps = {
  bundleList: BundleRowData[]
  developerMode?: boolean
  onSelect: (names: string[]) => void
  onDuplicate: (name: string) => void
  onCopySettings: (bundle: BundleRowData) => void
  toggleBundleStatus: (status: BundleStatus, name: string) => void
}

type BuildOptions = {
  // ctrl/cmd held on right click reveals delete for non archived bundles
  forceDelete?: boolean
}

export const useBundleMenuItems = ({
  bundleList,
  developerMode,
  onSelect,
  onDuplicate,
  onCopySettings,
  toggleBundleStatus,
}: UseBundleMenuItemsProps) => {
  const [updateBundle] = useUpdateBundleMutation()
  const [deleteBundle] = useDeleteBundleMutation()

  const prodBundleName = useMemo(() => bundleList.find((b) => b.isProduction)?.name, [bundleList])
  const stagingBundleName = useMemo(() => bundleList.find((b) => b.isStaging)?.name, [bundleList])
  const hasDevBundles = useMemo(() => bundleList.some((b) => b.isDev), [bundleList])

  const onArchive = useCallback(
    async (bundles: BundleRowData[], isArchived: boolean) => {
      try {
        await Promise.all(
          bundles.map((bundle) =>
            updateBundle({
              bundleName: bundle.name,
              bundlePatchModel: { isArchived },
              patch: { ...bundle, isArchived },
            } as any).unwrap(),
          ),
        )
        toast.success(`Bundles ${isArchived ? 'archived' : 'un-archived'}`)
      } catch {
        toast.error('Error archiving bundles')
      }
    },
    [updateBundle],
  )

  const onDelete = useCallback(
    (names: string[]) =>
      confirmDelete({
        label: `${names.length} bundles`,
        accept: async () => {
          try {
            await Promise.all(names.map((name) => deleteBundle({ name } as any).unwrap()))
            // clear selection on successful delete
            onSelect([])
          } catch {
            toast.error('Error deleting bundles')
          }
        },
      }),
    [deleteBundle, onSelect],
  )

  // actions for the current selection, the first selected bundle is the active one
  const buildActions = useCallback(
    (selection: string[], { forceDelete }: BuildOptions = {}): BundleMenuAction[] => {
      const selectedBundles = bundleList.filter((b) => selection.includes(b.name))
      const activeBundle = selectedBundles[0]
      if (!activeBundle) return []

      const { name, isArchived, isProduction, isStaging, isDev } = activeBundle
      const isMulti = selection.length > 1
      const actions: BundleMenuAction[] = []

      // you can only set production, staging, dev status on one bundle at a time
      const statusAction = (status: BundleStatus, disabledExtra?: boolean): BundleMenuAction => {
        const isStatus = !!activeBundle[`is${upperFirst(status)}`]
        return {
          id: `status-${status}`,
          label: `${isStatus ? 'Unset' : 'Set'} ${status}`,
          icon: isStatus ? 'remove' : 'add',
          run: () => toggleBundleStatus(status, name),
          disabled: isMulti || disabledExtra,
        }
      }

      if (!isArchived) {
        actions.push(statusAction('production', isDev))
        actions.push(statusAction('staging', isDev))
        if (developerMode) actions.push(statusAction('dev', isProduction || isStaging))
      }

      actions.push({
        id: 'duplicate',
        label: 'Duplicate and Edit',
        icon: 'edit_document',
        shortcut: getPlatformShortcutKey('D', [KeyMode.Shift]),
        run: () => onDuplicate(name),
        disabled: isMulti,
      })

      const devAvailable = hasDevBundles && developerMode
      const cannotCopySettings =
        isMulti ||
        // staging bundle with no production bundle to copy from
        (isStaging && !prodBundleName && !devAvailable) ||
        // production bundle with no staging bundle to copy from
        (isProduction && !stagingBundleName && !devAvailable) ||
        // bundle is not production or staging or dev
        (!isProduction && !isStaging && !isDev) ||
        (isProduction && isStaging)

      actions.push({
        id: 'copy-settings',
        label: 'Copy settings from...',
        icon: 'system_update_alt',
        run: () => onCopySettings(activeBundle),
        disabled: !!cannotCopySettings,
      })

      // archive if at least one is not archived
      const isArchiving = selectedBundles.some((b) => !b.isArchived)
      actions.push({
        id: 'archive',
        label: isArchiving ? 'Archive' : 'Unarchive',
        icon: isArchiving ? 'archive' : 'unarchive',
        run: () => onArchive(selectedBundles, isArchiving),
        disabled: isStaging || isProduction,
      })

      const allArchived = selectedBundles.every((b) => b.isArchived)
      if (forceDelete || isArchived) {
        actions.push({
          id: 'delete',
          label: 'Delete',
          icon: 'delete',
          run: () => onDelete(selection),
          disabled: isStaging || isProduction || (!allArchived && !forceDelete),
          danger: true,
        })
      }

      return actions
    },
    [
      bundleList,
      developerMode,
      hasDevBundles,
      prodBundleName,
      stagingBundleName,
      toggleBundleStatus,
      onDuplicate,
      onCopySettings,
      onArchive,
      onDelete,
    ],
  )

  return { buildActions }
}
