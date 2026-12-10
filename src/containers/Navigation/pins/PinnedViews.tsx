import { ReactNode, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'react-toastify'
import { Button, Dialog, Icon, InputText, SaveButton } from '@ynput/ayon-react-components'
import { useCreateViewMutation, useUpdateViewMutation } from '@shared/api'
import { Menu, MenuContainer } from '@shared/components'
import { copyToClipboard } from '@shared/util'
import { generateViewId, Views, ViewsProvider, type ViewSettings } from '@shared/containers/Views'
import { useAppDispatch } from '@state/store'
import PageSkeleton from '@components/PageSkeleton'
import type { NavLinkItem } from '@containers/header/AppNavLinks'
import {
  applyDraft,
  pinPagePath,
  pinnedViewPath,
  placePinnedTabs,
  samePageLink,
  type VisiblePin,
} from './pins'
import { pinTabId, tabId } from '../arrange'
import { canOpenTab, useNavAccess } from '../filterNavigation'
import type { NavItem } from '../types'
import type { usePinnedViews } from './usePinnedViews'
import type { PinnedView } from './types'
import {
  UPDATE_ACCESS,
  usePinnedView,
  usePinnedViewDrafts,
  usePinnedViewSettings,
} from './PinnedViewsHelpers'
import * as Styled from './PinnedViews.styled'

// ---------------------------------------------------------------------------------------------
// the views a project page runs on

interface PageViewsProps {
  /** none at Home */
  projectName?: string
  viewType?: string
  /** a saved view a pinned tab (or a link) opens, `?view=`: only on a page whose views pin */
  openViewId: string | null
  /** where to go when the user can't open that view: the page without it */
  fallbackPath: string
  children: ReactNode
}

/**
 * The page's views: its own selected view, or a saved view a pinned tab opens. Both are the same
 * provider, so switching between the page's tab and its pinned tabs keeps the slicer and the page.
 */
export const PageViews = ({
  projectName,
  viewType,
  openViewId,
  fallbackPath,
  children,
}: PageViewsProps) => {
  const dispatch = useAppDispatch()
  const pinned = useMemo(
    () => (openViewId && viewType ? { viewType, viewId: openViewId } : null),
    [openViewId, viewType],
  )
  const controlled = usePinnedViewSettings(projectName, pinned, fallbackPath)

  // a pinned view that hasn't loaded yet
  if (pinned && !controlled) return <PageSkeleton />

  return (
    <ViewsProvider
      viewType={viewType}
      projectName={projectName}
      dispatch={dispatch}
      controlled={controlled ?? undefined}
    >
      <Views />
      {children}
    </ViewsProvider>
  )
}

// ---------------------------------------------------------------------------------------------
// a name: "Save as new view"

interface NameDialogProps {
  header: string
  initial: string
  submitLabel: string
  onSubmit: (name: string) => Promise<unknown> | void
  onClose: () => void
}

const NameDialog = ({ header, initial, submitLabel, onSubmit, onClose }: NameDialogProps) => {
  const [name, setName] = useState(initial)
  const [saving, setSaving] = useState(false)
  const submit = async () => {
    if (!name.trim() || saving) return
    setSaving(true)
    try {
      await onSubmit(name.trim())
      onClose()
    } catch {
      // the caller showed what failed; the dialog stays open to try again
    } finally {
      setSaving(false)
    }
  }
  return (
    <Dialog
      isOpen
      size="sm"
      header={header}
      onClose={onClose}
      footer={
        <>
          <Button label="Cancel" variant="text" onClick={onClose} />
          <SaveButton label={submitLabel} active={!!name.trim()} saving={saving} onClick={submit} />
        </>
      }
    >
      <InputText
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
        style={{ width: '100%' }}
        aria-label={header}
      />
    </Dialog>
  )
}

// ---------------------------------------------------------------------------------------------
// the pinned tab's menu: the open view's changes, then the tab itself

export interface PinnedTabMenuTarget {
  pin: PinnedView
  element: HTMLElement
}

interface PinnedTabMenuProps {
  /** none at Home */
  projectName?: string
  pins: VisiblePin[]
  /** the pinned view open on the page, if any */
  openViewId?: string | null
  target: PinnedTabMenuTarget | null
  onClose: () => void
  /** the tab row as shown, by tab id: a tab moves within it */
  row: string[]
  move: (id: string, delta: -1 | 1) => Promise<unknown>
  unpin: (id: string) => Promise<unknown>
  repoint: (id: string, view: PinnedView) => Promise<unknown>
}

export const PinnedTabMenu = ({
  projectName,
  pins,
  openViewId,
  target,
  onClose,
  row,
  move,
  unpin,
  repoint,
}: PinnedTabMenuProps) => {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  // to the same page, keeping its open list
  const goTo = (path: string) => navigate(samePageLink(path, pathname, search))
  const { drafts, clearDraft, clearSavedDraft } = usePinnedViewDrafts()
  const [dialog, setDialog] = useState<null | { pin: PinnedView }>(null)
  const [createView] = useCreateViewMutation()
  const [updateView] = useUpdateViewMutation()

  // the menu's tab, or the dialog's once the menu has closed
  const pin = target?.pin ?? dialog?.pin
  const found = pin ? pins.find((item) => item.pin.id === pin.id) : undefined
  const listed = found?.view
  // the page it pins from, which its links open
  const module = found?.page.module ?? ''
  const index = pin ? row.indexOf(pinTabId(pin.id)) : -1
  const isOpen = !!pin && pin.id === openViewId
  const draft = pin ? drafts[pin.id] : undefined

  // the open view's saved settings, already loaded by the page; nothing while the menu is closed
  const { view, refetchList } = usePinnedView(
    projectName,
    pin?.viewType ?? 'overview',
    pin?.id ?? '',
    !pin,
  )
  const viewProject = listed?.scope === 'project' ? projectName : undefined
  const merged = view ? applyDraft(view.settings as ViewSettings, draft) : undefined
  const label = listed?.label || 'View'

  const saveChanges = async () => {
    if (!pin || !merged) return
    // edits made while it saves stay a draft
    const submitted = draft
    try {
      await updateView({
        viewType: pin.viewType,
        viewId: pin.id,
        projectName: viewProject,
        genericViewPatchModel: { settings: merged },
      }).unwrap()
      clearSavedDraft(pin.id, submitted)
      toast.success(`Saved the changes to "${label}"`)
    } catch (error: any) {
      toast.error(error?.data?.detail || "Couldn't save the view")
    }
  }

  const saveAsNew = async (old: PinnedView, name: string) => {
    if (!merged) return
    // edits made while it saves stay a draft of the old view
    const submitted = draft
    const id = generateViewId()
    try {
      await createView({
        viewType: old.viewType,
        projectName: viewProject,
        // a saved view: without `working: false` it would replace the user's working view
        genericViewPostModel: { id, label: name, working: false, settings: merged },
      }).unwrap()
    } catch (error: any) {
      toast.error(error?.data?.detail || "Couldn't save the view")
      throw error
    }
    const next: PinnedView = {
      id,
      viewType: old.viewType,
      scope: viewProject ? 'project' : 'studio',
      ...(viewProject ? { projectName: viewProject } : {}),
    }
    // a studio view: creating it refreshes the studio list, not this project's, which holds it too
    try {
      const refreshed = await refetchList().unwrap()
      if (!refreshed.some((item) => item.id === id)) throw new Error('not listed')
      await repoint(old.id, next)
    } catch {
      // the view is saved (trying again would save it twice): the tab and its draft stay
      toast.error(`Saved "${name}", but couldn't move the tab to it. Pin it from the views menu.`)
      return
    }
    clearSavedDraft(old.id, submitted)
    goTo(pinnedViewPath(projectName, module, next.id))
  }

  const items = !pin
    ? []
    : [
        ...(isOpen
          ? [
              {
                id: 'save',
                label: 'Save changes to view',
                icon: 'save',
                disabled: !draft || (listed?.accessLevel ?? 0) < UPDATE_ACCESS,
                onClick: saveChanges,
              },
              {
                id: 'save-as',
                label: 'Save as new view…',
                icon: 'add',
                onClick: () => setDialog({ pin }),
              },
              {
                id: 'revert',
                label: 'Revert changes',
                icon: 'undo',
                disabled: !draft,
                onClick: () => clearDraft(pin.id),
              },
              { id: 'divider' },
            ]
          : []),
        {
          id: 'left',
          label: 'Move left',
          icon: 'arrow_back',
          disabled: index <= 0,
          onClick: () => move(pin.id, -1),
        },
        {
          id: 'right',
          label: 'Move right',
          icon: 'arrow_forward',
          disabled: index === -1 || index >= row.length - 1,
          onClick: () => move(pin.id, 1),
        },
        { id: 'divider' },
        {
          id: 'copy',
          label: 'Copy link',
          icon: 'link',
          onClick: () =>
            copyToClipboard(window.location.origin + pinnedViewPath(projectName, module, pin.id)),
        },
        {
          id: 'new-tab',
          label: 'Open in new browser tab',
          icon: 'open_in_new',
          onClick: () => window.open(pinnedViewPath(projectName, module, pin.id), '_blank'),
        },
        { id: 'divider' },
        {
          id: 'unpin',
          label: 'Unpin',
          icon: 'keep_off',
          onClick: () => {
            unpin(pin.id)
            // the open tab is gone: back to the page with its own view
            if (isOpen) goTo(pinPagePath(projectName, module))
          },
        },
      ]

  return (
    <>
      <MenuContainer
        id="pinned-tab"
        isOpen={!!target}
        onDismiss={onClose}
        target={target?.element ?? null}
        align="left"
      >
        <Menu menu={items} />
      </MenuContainer>
      {dialog && (
        <NameDialog
          header="Save as new view"
          initial={`${label} (copy)`}
          submitLabel="Save view"
          onSubmit={(name) => saveAsNew(dialog.pin, name)}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  )
}

// ---------------------------------------------------------------------------------------------
// what a pinned tab adds after its name: a dot for unsaved changes, the menu on the open tab

interface PinnedTabEndProps {
  edited: boolean
  open: boolean
  /** opens the tab's menu, beside the tab */
  onMenu: (tab: HTMLElement) => void
}

export const PinnedTabEnd = ({ edited, open, onMenu }: PinnedTabEndProps) => (
  <>
    {edited && <Styled.EditedDot data-tooltip="Unsaved changes" />}
    {open && (
      <Styled.TabMenuIcon
        icon="expand_more"
        role="button"
        aria-label="Tab menu"
        onClick={(e) => {
          // the icon sits inside the tab's link
          e.preventDefault()
          e.stopPropagation()
          const tab = (e.currentTarget as HTMLElement).closest('li')
          if (tab) onMenu(tab)
        }}
      />
    )}
  </>
)

// ---------------------------------------------------------------------------------------------
// pinned tabs in the navigation: next to their page, with their controls

/**
 * The items with each pinned view's tab right after the page it comes from, in whichever item
 * holds it; a pin whose page isn't here (an addon that isn't installed) has no tab. The tab has
 * its page's icon, or its item's (an addon page).
 */
export const withPinnedTabs = (
  items: NavItem[],
  pinned: VisiblePin[],
  projectName?: string,
): NavItem[] => {
  items.forEach((item) => {
    const own = pinned
      .filter(({ page }) => item.tabs.some((tab) => !tab.pinnedView && tab.module === page.module))
      .map(({ pin, view, page }) => ({
        name: view.label,
        path: pinnedViewPath(projectName, page.module, pin.id),
        module: page.module,
        pinnedView: pin.id,
        startContent: <Icon icon={page.icon ?? item.icon} className="pin-icon" />,
      }))
    if (own.length) item.tabs = placePinnedTabs(item.tabs, own)
  })
  return items
}

interface PinnedTabRowProps {
  /** the row's tabs, as arranged */
  tabs: NavLinkItem[]
  /** the sidebar item the row belongs to */
  itemId: string
  pinnedViews: ReturnType<typeof usePinnedViews>
  /** none at Home */
  projectName?: string
  /** the pinned view open on the page, `?view=` */
  openViewId: string | null
}

/**
 * A tab row's pinned tabs with their controls (a dot for unsaved changes, the menu on the open
 * tab and on right-click), and that menu to render with the page.
 */
export const usePinnedTabRow = ({
  tabs,
  itemId,
  pinnedViews,
  projectName,
  openViewId,
}: PinnedTabRowProps) => {
  const access = useNavAccess()
  const { drafts } = usePinnedViewDrafts()
  const [target, setTarget] = useState<PinnedTabMenuTarget | null>(null)

  // the tabs the row shows, by id: a pinned tab moves within them
  const shownRow = useMemo(
    () =>
      tabs
        .filter((tab) => canOpenTab(tab, access))
        .flatMap((tab) => {
          const id = tabId(tab)
          return id ? [id] : []
        }),
    [tabs, access],
  )

  const withControls = useMemo(
    () =>
      tabs.map((tab) => {
        const pin = pinnedViews.visible.find((item) => item.pin.id === tab.pinnedView)?.pin
        if (!pin) return tab
        const openMenu = (element: HTMLElement) => setTarget({ pin, element })
        return {
          ...tab,
          onContextMenu: (e: React.MouseEvent<HTMLElement>) => {
            e.preventDefault()
            openMenu(e.currentTarget)
          },
          endContent: (
            <PinnedTabEnd
              edited={!!drafts[pin.id]}
              open={openViewId === pin.id}
              onMenu={openMenu}
            />
          ),
        }
      }),
    [tabs, pinnedViews.visible, drafts, openViewId],
  )

  const menu = (
    <PinnedTabMenu
      projectName={projectName}
      pins={pinnedViews.visible}
      openViewId={openViewId}
      target={target}
      onClose={() => setTarget(null)}
      row={shownRow}
      move={(id, delta) => pinnedViews.move(id, delta, { itemId, ids: shownRow })}
      unpin={pinnedViews.unpin}
      repoint={pinnedViews.repoint}
    />
  )

  return { tabs: withControls, menu }
}
