import { useEffect, useMemo } from 'react'
import { shallowEqual } from 'react-redux'
import { toast } from 'react-toastify'
import { getRequestErrorString } from '@shared/util'
import { viewsQueries } from '@shared/api'
import type { PinnableView, ViewPins } from '@shared/containers/Views'
import { useAppDispatch, useAppSelector } from '@state/store'
import { useNavArrangement } from '../NavArrangement'
import { visiblePins } from './pins'
import type { PinPage, PinnedView } from './types'

/**
 * The views lists of these view types (the views the user can read), loaded while the caller is
 * mounted: the queries the pages make, so they share the cache. The types come and go with the
 * addons, and hooks can't loop over them, so each list is subscribed to here.
 */
const useViewLists = (viewTypes: string[], projectName?: string) => {
  const dispatch = useAppDispatch()
  const key = viewTypes.join('\n')
  useEffect(() => {
    const subscriptions = key
      .split('\n')
      .filter(Boolean)
      .map((viewType) =>
        dispatch(viewsQueries.endpoints.listViews.initiate({ viewType, projectName })),
      )
    return () => subscriptions.forEach((subscription) => subscription.unsubscribe())
  }, [dispatch, key, projectName])
  return useAppSelector(
    (state) =>
      Object.fromEntries(
        viewTypes.map((viewType) => [
          viewType,
          viewsQueries.endpoints.listViews.select({ viewType, projectName })(state).data,
        ]),
      ),
    shallowEqual,
  )
}

/** outside editing, the arrangement asks to customize the layout before a pin changes */
export const CUSTOMIZE_HINT = 'customize layout'
/**
 * The saved views pinned as tabs in a project, or at Home without one (the arrangement's:
 * `NavArrangement`), the ones the user can read, and changing them. `pages` are the context's
 * pages whose views pin: AYON's, and at Home the addon pages with a view type.
 */
export const usePinnedViews = (pages: PinPage[], projectName?: string) => {
  const { pins, edit } = useNavArrangement()
  const enabled = !!pins
  const list = useMemo(() => pins?.list ?? [], [pins?.list])
  const viewTypes = useMemo(() => pages.map((page) => page.viewType), [pages])

  // the lists of the view types something is pinned from
  const listed = useMemo(
    () =>
      enabled ? viewTypes.filter((viewType) => list.some((pin) => pin.viewType === viewType)) : [],
    [enabled, viewTypes, list],
  )
  const readable = useViewLists(listed, projectName)

  const visible = useMemo(
    () => (enabled ? visiblePins(list, readable, pages, projectName) : []),
    [enabled, list, readable, pages, projectName],
  )

  // what the user does from a button or menu: a failure says so instead of failing silently, and
  // resolves false as a declined change does
  const report = (action: Promise<unknown>) =>
    action.catch((error) => {
      toast.error(`Couldn't change your pinned tabs: ${getRequestErrorString(error)}`)
      return false
    })

  // the pin buttons wait for the arrangement: a pin made before it loads would be made on nothing
  const viewPins: ViewPins | null = useMemo(
    () =>
      pins?.ready
        ? {
            viewTypes,
            isPinned: (viewId: string) => pins.list.some((pin) => pin.id === viewId),
            togglePin: (view) => void report(pins.toggle(view, projectName)),
            // outside editing, a pin is made by customizing the layout (the arrangement asks)
            hint: edit ? undefined : CUSTOMIZE_HINT,
          }
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pins, projectName, viewTypes, !!edit],
  )

  return {
    enabled,
    /** a page of this view type pins its views, and opens one by link (`?view=`) */
    pinsFrom: (viewType?: string) => enabled && !!viewType && viewTypes.includes(viewType),
    visible,
    /** for the views menu's pin buttons */
    viewPins,
    /** how a pin change happens outside editing, for its buttons */
    hint: edit ? undefined : CUSTOMIZE_HINT,
    unpin: (id: string) => (pins ? report(pins.unpin(id)) : Promise.resolve()),
    /** pins a view just saved; resolves false when it wasn't pinned (declined, or failed) */
    pinNew: viewPins ? (view: PinnableView) => report(pins!.toggle(view, projectName)) : undefined,
    // Save as new reports its own failure
    repoint: (id: string, view: PinnedView) => (pins ? pins.repoint(id, view) : Promise.resolve()),
  }
}
