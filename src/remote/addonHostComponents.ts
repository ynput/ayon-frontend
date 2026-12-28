// The layout components addons get from the host (registered in addonHost.ts), in one module that
// loads when an addon first renders one of them. They bring the project page layout, slicer,
// tables and editors, which the start up bundle does not need.
export { ProjectPageLayoutHost, SlicerHost } from '@shared/components/AddonLayout/AddonLayout'
export { AddonEntityPicker } from '@shared/components/AddonLayout/AddonEntityPicker'
export { AddonListPicker } from '@shared/components/AddonLayout/AddonListPicker'
export { AddonMoreMenu } from '@shared/components/AddonLayout/AddonMoreMenu'
export { AddonPanelTabHeader } from '@shared/components/AddonLayout/AddonPanelTabHeader'
export { AddonTabbedPanel } from '@shared/components/AddonLayout/AddonTabbedPanel'
export { PanelAddonTab } from '@shared/components/PanelTabs'
export { StudioPageLayoutHost } from '@shared/components/AddonLayout/StudioPageLayout'
export { AppProjectListHost } from './AddonLayout'
