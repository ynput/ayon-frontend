import { provideHost } from '@ynput/ayon-addon/host'
import type { AddonUser } from '@ynput/ayon-addon'
import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router-dom'
import store from '@state/store'
import { openViewer } from '@state/viewer'
import { useAddonContextMenu } from '@shared/components/AddonLayout/useAddonContextMenu'
import { openAddonDialog } from '@shared/components/AddonLayout/addonDialogStore'
import { afterStartup, lazyComponent } from '@shared/util'
import { LazyEntityTable } from './EntityTable/LazyEntityTable'
import { useImportDialogContext } from '@containers/ImportDialog/context/ImportDialogProviderInstance'
import {
  isDetailsPipPage,
  openViewerFromPip,
  usePipNavigate,
} from '@shared/containers/DetailsPanel/components/DetailsPanelFloating/detailsPip'

// The host's implementations of what @ynput/ayon-addon exports but can't build itself
// (it imports nothing from this app). See src/remote/AGENTS.md.

type UserState = ReturnType<typeof store.getState>['user']

const toAddonUser = (user: UserState): AddonUser | undefined =>
  user.name
    ? {
        name: user.name,
        fullName: user.attrib?.fullName || undefined,
        email: user.attrib?.email || undefined,
        isAdmin: !!user.data?.isAdmin,
        isManager: !!user.data?.isManager || !!user.data?.isAdmin,
        isGuest: !!user.data?.isGuest,
        // set by the server's /users/me; the slice's initial state doesn't list it
        isService: !!(user.data as { isService?: boolean } | undefined)?.isService,
        isDeveloper: !!user.attrib?.developerMode,
      }
    : undefined

// Reads the host's store, not the nearest redux Provider's: addons render host components inside
// their own store (e.g. the review addon's session cards), which has no user.
const useUser = (): AddonUser | undefined => {
  const user = useSyncExternalStore(store.subscribe, () => store.getState().user)
  return useMemo(() => toAddonUser(user), [user])
}

// the layout components load with the first addon that renders one (addonHostComponents.ts)
const loadComponents = () => import('./addonHostComponents')
const ProjectPageLayout = lazyComponent(() => loadComponents().then((m) => m.ProjectPageLayoutHost))
const Slicer = lazyComponent(() => loadComponents().then((m) => m.SlicerHost))
const StudioPageLayout = lazyComponent(() => loadComponents().then((m) => m.StudioPageLayoutHost))
const ProjectList = lazyComponent(() => loadComponents().then((m) => m.AppProjectListHost))
const EntityPicker = lazyComponent(() => loadComponents().then((m) => m.AddonEntityPicker))
const ListPicker = lazyComponent(() => loadComponents().then((m) => m.AddonListPicker))
const MoreMenu = lazyComponent(() => loadComponents().then((m) => m.AddonMoreMenu))
const PanelTabHeader = lazyComponent(() => loadComponents().then((m) => m.AddonPanelTabHeader))
const ContributionTab = lazyComponent(() => loadComponents().then((m) => m.PanelAddonTab))
const TabbedPanel = lazyComponent(() => loadComponents().then((m) => m.AddonTabbedPanel))

// Must run before the first render.
export const provideAddonHost = () => {
  // most addon pages render these: have them ready before one opens
  afterStartup(() => void loadComponents())
  provideHost({
    useUser,
    getUser: () => toAddonUser(store.getState().user),
    dispatch: store.dispatch,
    openViewer: (target) => {
      // the picture-in-picture details panel: the viewer opens in the main window
      if (isDetailsPipPage()) openViewerFromPip(target)
      else store.dispatch(openViewer(target))
    },
    useContextMenu: useAddonContextMenu,
    // a `dialog` from activateContribution (useSlotMenuItems, addons' own slots)
    openDialog: (contribution, context) => openAddonDialog(contribution as never, context as never),
    components: {
      ProjectPageLayout,
      Slicer,
      StudioPageLayout,
      ProjectList,
      EntityPicker,
      ListPicker,
      MoreMenu,
      PanelTabHeader,
      ContributionTab,
      TabbedPanel,
      EntityTable: LazyEntityTable,
    },
  })
}

// the picture-in-picture details panel navigates the main window
const useHostNavigate = isDetailsPipPage() ? usePipNavigate : useNavigate

// Gives the package the router's navigate (navigate, navigateToEntity). Render it inside <BrowserRouter>.
export const AddonHostNavigation = () => {
  const navigate = useHostNavigate()
  useEffect(() => provideHost({ navigate: (to) => navigate(to) }), [navigate])
  return null
}

// Gives the package AYON's import dialog (openImport). Render it inside <ImportDialogProvider>.
export const AddonHostImport = () => {
  const { openForAddon } = useImportDialogContext()
  useEffect(() => provideHost({ openImport: openForAddon }), [openForAddon])
  return null
}
