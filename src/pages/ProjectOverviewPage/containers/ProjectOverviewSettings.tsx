import { ProjectTableSettings, ProjectTableSettingsProps } from '@shared/components'
import { SettingSwitch } from '@shared/components/ProjectTableSettings/ColumnsSettings'
import {
  useAddonTableColumns,
  useProjectTableContext,
  useTaskColumns,
} from '@shared/containers/ProjectTreeTable'
import { useOverviewViewSettings, useViewsContext, useViewUpdateHelper } from '@shared/containers'
import { useAddonCustomizeSections } from '@shared/components/ProjectTableSettings/useAddonCustomizeSections'
import { FC, useMemo } from 'react'

interface ProjectOverviewSettingsProps extends Omit<ProjectTableSettingsProps, 'scope'> {}

const ProjectOverviewSettings: FC<ProjectOverviewSettingsProps> = ({ ...props }) => {
  const { settingsColumns: addonSettingsColumns } = useAddonTableColumns('overview')
  const { showHierarchy, isFlatFolderView } = useProjectTableContext()
  const hasTaskColumns = showHierarchy || !!isFlatFolderView
  const { settingsColumns: taskSettingsColumns } = useTaskColumns(hasTaskColumns)
  const settingsColumns = useMemo(
    () => [...taskSettingsColumns, ...addonSettingsColumns],
    [taskSettingsColumns, addonSettingsColumns],
  )
  const { viewSettings } = useViewsContext()
  const { updateViewSettings } = useViewUpdateHelper()
  const { dynamicTaskColumns, onUpdateDynamicTaskColumns } = useOverviewViewSettings({
    viewSettings,
    updateViewSettings,
  })
  // sections addons contribute (projectTable.customizeSection slot)
  const addonSections = useAddonCustomizeSections('overview')
  const settings = useMemo(
    () => [
      {
        id: 'dynamic-task-columns',
        component: (
          <SettingSwitch
            icon="view_week"
            label="Hide empty task columns"
            disabled={!hasTaskColumns}
            data-tooltip={
              hasTaskColumns
                ? 'Show a task column only while the rows in view have tasks of its type. Follows the selection, filters and search.'
                : 'Task columns show on folder rows only'
            }
            checked={dynamicTaskColumns && hasTaskColumns}
            onChange={onUpdateDynamicTaskColumns}
          />
        ),
      },
      ...addonSections,
    ],
    [addonSections, dynamicTaskColumns, hasTaskColumns, onUpdateDynamicTaskColumns],
  )
  return (
    <ProjectTableSettings
      {...props}
      settings={settings}
      scope={'task'}
      extraColumns={settingsColumns}
    />
  )
}

export default ProjectOverviewSettings
