import { ReactNode, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'react-toastify'
import { Button, Dialog, Icon, InputText, SaveButton } from '@ynput/ayon-react-components'
import { useCreateViewMutation, useListViewsQuery, useUpdateViewMutation } from '@shared/api'
import { Menu, MenuContainer } from '@shared/components'
import { copyToClipboard } from '@shared/util'
import {
  generateViewId,
  Views,
  ViewsProvider,
  type PinnableView,
  type ViewSettings,
} from '@shared/containers/Views'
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
import type { NavItem } from '../types'
import type { usePinnedViews } from './usePinnedViews'
import { BUILT_IN_VIEWS, builtInDraftId, type BuiltInView, type PinnedView } from './types'
import {
  UPDATE_ACCESS,
  useBuiltInViewSettings,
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
  /** resolves false when it wasn't made (declined) */
  unpin: (id: string) => Promise<unknown>
  repoint: (id: string, view: PinnedView) => Promise<unknown>
  /** how unpinning happens, after its label (outside editing) */
  hint?: string
}

export const PinnedTabMenu = ({
  projectName,
  pins,
  openViewId,
  target,
  onClose,
  unpin,
  repoint,
  hint,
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
          label: hint ? `Unpin (${hint})` : 'Unpin',
          icon: 'keep_off',
          onClick: () =>
            void unpin(pin.id).then((made) => {
              // the open tab is gone: back to the page with its own view
              if (made !== false && isOpen) goTo(pinPagePath(projectName, module))
            }),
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
// the menu of a tab AYON ships (a built-in view): its changes, and its link

export interface BuiltInTabMenuTarget {
  view: BuiltInView
  element: HTMLElement
}

interface BuiltInTabMenuProps {
  projectName: string
  /** the built-in view open on the page, if any */
  openViewId?: string | null
  target: BuiltInTabMenuTarget | null
  onClose: () => void
  /**
   * pins a saved view as a tab, resolving false when it wasn't (outside editing the user may
   * decline to customize the layout); without it the changes can't be kept as a view
   */
  pinView?: (view: PinnableView) => Promise<unknown>
}

export const BuiltInTabMenu = ({
  projectName,
  openViewId,
  target,
  onClose,
  pinView,
}: BuiltInTabMenuProps) => {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const { drafts, clearDraft, clearSavedDraft } = usePinnedViewDrafts()
  const [saveAs, setSaveAs] = useState<BuiltInView | null>(null)
  const [createView] = useCreateViewMutation()

  // the menu's tab, or the dialog's once the menu has closed
  const view = target?.view ?? saveAs ?? undefined
  const isOpen = !!view && view.id === openViewId
  const draftId = view ? builtInDraftId(view, projectName) : ''
  const draft = view ? drafts[draftId] : undefined
  // the open tab's; nothing while the menu is closed
  const shipped = useBuiltInViewSettings(isOpen ? view : undefined)
  const merged = shipped ? applyDraft(shipped, draft) : undefined
  const { refetch: refetchList } = useListViewsQuery(
    { viewType: view?.viewType ?? 'overview', projectName },
    { skip: !saveAs },
  )

  const saveAsNew = async (from: BuiltInView, name: string) => {
    if (!merged || !pinView) return
    // edits made while it saves stay a draft
    const submitted = draft
    const id = generateViewId()
    try {
      await createView({
        viewType: from.viewType,
        // the project's: its columns are the project's task types
        projectName,
        // a saved view: without `working: false` it would replace the user's working view
        genericViewPostModel: { id, label: name, working: false, settings: merged },
      }).unwrap()
    } catch (error: any) {
      toast.error(error?.data?.detail || "Couldn't save the view")
      throw error
    }
    // a pinned tab shows once the view is in the list
    await refetchList()
      .unwrap()
      .catch(() => undefined)
    const pinned = await pinView({ id, label: name, viewType: from.viewType, scope: 'project' })
    // not pinned: the changes stay on Task progress, the saved view is in the views menu
    if (pinned === false) {
      toast.info(`"${name}" is saved, but not pinned as a tab. Open it from the views menu.`)
      return
    }
    clearSavedDraft(builtInDraftId(from, projectName), submitted)
    navigate(samePageLink(pinnedViewPath(projectName, from.module, id), pathname, search))
  }

  const link = view ? pinnedViewPath(projectName, view.module, view.id) : ''
  const items = !view
    ? []
    : [
        ...(isOpen
          ? [
              ...(pinView
                ? [
                    {
                      id: 'save-as',
                      label: 'Save as new view…',
                      icon: 'add',
                      disabled: !merged,
                      onClick: () => setSaveAs(view),
                    },
                  ]
                : []),
              {
                id: 'revert',
                label: 'Revert changes',
                icon: 'undo',
                disabled: !draft,
                onClick: () => clearDraft(draftId),
              },
              { id: 'divider' },
            ]
          : []),
        {
          id: 'copy',
          label: 'Copy link',
          icon: 'link',
          onClick: () => copyToClipboard(window.location.origin + link),
        },
        {
          id: 'new-tab',
          label: 'Open in new browser tab',
          icon: 'open_in_new',
          onClick: () => window.open(link, '_blank'),
        },
      ]

  return (
    <>
      <MenuContainer
        id="built-in-tab"
        isOpen={!!target}
        onDismiss={onClose}
        target={target?.element ?? null}
        align="left"
      >
        <Menu menu={items} />
      </MenuContainer>
      {saveAs && (
        <NameDialog
          header="Save as new view"
          initial={`${saveAs.label} (copy)`}
          submitLabel="Save view"
          onSubmit={(name) => saveAsNew(saveAs, name)}
          onClose={() => setSaveAs(null)}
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
  pinnedViews: ReturnType<typeof usePinnedViews>
  /** none at Home */
  projectName?: string
  /** the pinned view open on the page, `?view=` */
  openViewId: string | null
  /** the page on screen: a built-in view's tab is open only on its own page */
  module?: string
}

/**
 * A tab row's pinned tabs with their controls (a dot for unsaved changes, the menu on the open
 * tab and on right-click), and that menu to render with the page. A view AYON ships (a built-in
 * view, in a project) gets the same controls and its own menu.
 */
export const usePinnedTabRow = ({
  tabs,
  pinnedViews,
  projectName,
  openViewId,
  module,
}: PinnedTabRowProps) => {
  const { drafts } = usePinnedViewDrafts()
  const [target, setTarget] = useState<PinnedTabMenuTarget | null>(null)
  const [builtInTarget, setBuiltInTarget] = useState<BuiltInTabMenuTarget | null>(null)

  const withControls = useMemo(
    () =>
      tabs.map((tab) => {
        // a view AYON ships as a tab: its changes are a draft too, kept per project
        const builtIn = projectName
          ? BUILT_IN_VIEWS.find((view) => view.id === tab.pinnedView)
          : undefined
        if (builtIn && projectName) {
          const openMenu = (element: HTMLElement) => setBuiltInTarget({ view: builtIn, element })
          return {
            ...tab,
            onContextMenu: (e: React.MouseEvent<HTMLElement>) => {
              e.preventDefault()
              openMenu(e.currentTarget)
            },
            endContent: (
              <PinnedTabEnd
                edited={!!drafts[builtInDraftId(builtIn, projectName)]}
                open={openViewId === builtIn.id && module === builtIn.module}
                onMenu={openMenu}
              />
            ),
          }
        }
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
    [tabs, pinnedViews.visible, drafts, openViewId, projectName, module],
  )

  const menu = (
    <>
      <PinnedTabMenu
        projectName={projectName}
        pins={pinnedViews.visible}
        openViewId={openViewId}
        target={target}
        onClose={() => setTarget(null)}
        unpin={pinnedViews.unpin}
        repoint={pinnedViews.repoint}
        hint={pinnedViews.hint}
      />
      {projectName && (
        <BuiltInTabMenu
          projectName={projectName}
          openViewId={BUILT_IN_VIEWS.some((view) => view.module === module) ? openViewId : null}
          target={builtInTarget}
          onClose={() => setBuiltInTarget(null)}
          pinView={pinnedViews.pinNew}
        />
      )}
    </>
  )

  return { tabs: withControls, menu }
}
