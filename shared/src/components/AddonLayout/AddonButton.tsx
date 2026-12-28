// The host's button for header.item, projectTable.toolbarItem and activityFeed.headerItem
// contributions (@ynput/ayon-addon). The addon picks what a click does; the host draws the button
// (renderButton), the menu and the popover, so they look like AYON's own; the dialog opens in
// AddonDialogOutlet. Used by the app's header and toolbars, the activity feed's header and the
// dev shell.
import { ReactNode, useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ContributionView, prefetchPiece, runContribution } from '@ynput/ayon-addon'
import type { AddonMenuItem, AnyContribution, Contribution, SlotMap } from '@ynput/ayon-addon'
import {
  contributionTags,
  loadPiece,
  pieceContext,
  reportContributionError,
  useContributionWrappers,
} from '@ynput/ayon-addon/host'
import { Menu } from '@shared/components/Menu/Menu'
import type { MenuItemType } from '@shared/components/Menu/Menu'
import { MenuContainer } from '@shared/components/Menu/MenuContainer'
import { useMenuContext } from '@shared/context'
import { closeAddonDialog, openAddonDialog, useAddonDialogOpen } from './addonDialogStore'
import { AddonPopover } from './AddonPopover'
import { getButtonAction, toMenuItems } from './AddonButtonHelpers'
import type { ButtonSlot } from './AddonButtonHelpers'

export interface AddonButtonRenderProps {
  ref: (element: HTMLElement | null) => void
  /** its dialog, menu or popover is open */
  active: boolean
  onClick: () => void
  onMouseEnter: () => void
}

export interface AddonButtonProps<S extends ButtonSlot> {
  contribution: Contribution<S>
  /** the slot's context, without `navigate` (the button adds it) */
  context: Omit<SlotMap[S]['context'], 'navigate'>
  /** the host's button; not called for a `component` item, which draws itself */
  renderButton: (props: AddonButtonRenderProps) => ReactNode
  /** dev shell: open the dialog or popover right away */
  autoOpen?: boolean
  /** dev shell: the context the item's code gets */
  onContext?: (context: object) => void
}

export const AddonButton = <S extends ButtonSlot>({
  contribution,
  context,
  renderButton,
  autoOpen,
  onContext,
}: AddonButtonProps<S>) => {
  const any = contribution as unknown as AnyContribution
  const action = getButtonAction(any)
  const navigate = useNavigate()
  const actionContext = useMemo(
    () => ({ ...context, navigate: (to: string) => navigate(to) } as SlotMap[S]['context']),
    [context, navigate],
  )

  // dialog: the host's Dialog around the addon's content, in AddonDialogOutlet
  const dialogOpen = useAddonDialogOpen(any)
  const dialogContext = useMemo(
    () => ({ ...actionContext, close: closeAddonDialog }),
    [actionContext],
  )
  const openDialog = useCallback(
    () => openAddonDialog(contribution, actionContext),
    [contribution, actionContext],
  )
  useEffect(() => {
    if (autoOpen && action === 'dialog') openDialog()
    // once, when the dev shell shows the item
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // popover: the header menus' container around the addon's content; its own open state, so a
  // menu opened inside it (the app has one open menu at a time) doesn't close it
  // the app's one open menu, which the popover closes when it opens
  const { menuOpen, setMenuOpen, toggleMenuOpen } = useMenuContext()
  const [popoverOpen, setPopoverOpen] = useState(!!autoOpen && action === 'popover')
  const closePopover = useCallback(() => setPopoverOpen(false), [])
  // opening it closes the app's open menu, as opening another header menu would
  const togglePopover = useCallback(() => {
    if (!popoverOpen) setMenuOpen(false)
    setPopoverOpen((open) => !open)
  }, [popoverOpen, setMenuOpen])
  const popoverContext = useMemo(
    () => ({ ...actionContext, close: closePopover }),
    [actionContext, closePopover],
  )
  // a `component` with a `popover` is the popover's button
  const buttonContext = useMemo(
    () => (any.popover ? { ...actionContext, popoverOpen, togglePopover } : actionContext),
    [any.popover, actionContext, popoverOpen, togglePopover],
  )

  // menu: the shared Menu under the button, like the header's help menu
  // keys are unique per slot only: a header item and a toolbar item may share one
  const menuId = `addon:${any.slot}:${any.key}`
  const [menuItems, setMenuItems] = useState<MenuItemType[]>([])
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const wrappers = useContributionWrappers()

  useEffect(
    () =>
      onContext?.(
        action === 'dialog' ? dialogContext : action === 'popover' ? popoverContext : actionContext,
      ),
    [onContext, action, dialogContext, popoverContext, actionContext],
  )

  const popover = action === 'popover' && (
    <AddonPopover
      contribution={contribution}
      context={popoverContext}
      open={popoverOpen}
      anchor={anchor}
    />
  )

  if (any.component) {
    const view = <ContributionView contribution={contribution} context={buttonContext} />
    if (!popover) return view
    return (
      <>
        {/* the popover hangs from the component's box */}
        <span
          ref={setAnchor}
          className="addon-popover-anchor"
          style={{ display: 'inline-flex' }}
          onMouseEnter={() => prefetchPiece(any.popover as never)}
        >
          {view}
        </span>
        {popover}
      </>
    )
  }

  const onClick = () => {
    if (action === 'to') navigate(any.to as string)
    else if (action === 'run') runContribution(contribution, actionContext)
    else if (action === 'dialog') {
      if (dialogOpen) closeAddonDialog()
      else openDialog()
    } else if (action === 'popover') togglePopover()
    else if (action === 'menu') {
      if (menuOpen === menuId) return setMenuOpen(false)
      // the items are built each time the menu opens, from the current context
      loadPiece(any.menu as never)
        .then((build) => {
          if (typeof build !== 'function') throw new Error('"menu" has no default export function')
          return (build as (ctx: object) => AddonMenuItem[] | Promise<AddonMenuItem[]>)(
            pieceContext(any, actionContext),
          )
        })
        .then((items) => {
          setMenuItems(toMenuItems(items, (error) => reportContributionError(any, error)))
          toggleMenuOpen(menuId)
        })
        .catch((error) => reportContributionError(any, error))
    }
  }

  const button = renderButton({
    ref: setAnchor,
    active: dialogOpen || popoverOpen || menuOpen === menuId,
    onClick,
    onMouseEnter: () => action && action !== 'to' && prefetchPiece(any[action] as never),
  })
  // the slot inspector's tags, while it is on (ContributionView does the same for a component),
  // on a wrapper that stays while the inspector is available, so the button isn't remounted
  const tags = contributionTags(any)
  const wrapped = wrappers || !!tags

  return (
    <>
      {wrapped ? (
        <span style={{ display: 'contents' }} data-ayon-wrap="" {...tags}>
          {button}
        </span>
      ) : (
        button
      )}
      {action === 'menu' && (
        <MenuContainer id={menuId} target={anchor}>
          <Menu menu={menuItems} />
        </MenuContainer>
      )}
      {popover}
    </>
  )
}
