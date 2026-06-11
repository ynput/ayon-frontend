import { useListsAttributesContext } from '@pages/ProjectListsPage/context/ListsAttributesContext'
import { FC } from 'react'
import { toast } from 'react-toastify'
import { ProjectTableSettings } from '@shared/components'
import NameTemplateSetting from '@shared/components/ProjectTableSettings/NameTemplateSetting'
import { SettingHighlightedId } from '@shared/context'
import { confirmDelete } from '@shared/util'
import { useListsModuleContext } from '@pages/ProjectListsPage/context/ListsModulesContext'
import { useListsContext } from '@pages/ProjectListsPage/context'
import { useListItemsDataContext } from '@pages/ProjectListsPage/context/ListItemsDataContext'

export interface ListsTableSettingsProps {
  onGoTo: (name: string) => void
  extraColumns: { value: string; label: string }[]
  highlightedSetting: SettingHighlightedId
}

export const ListsTableSettings: FC<ListsTableSettingsProps> = ({
  onGoTo,
  extraColumns,
  highlightedSetting,
}) => {
  const { selectedList, isReview } = useListsContext()
  const { listAttributes, entityAttribFields, updateAttributes, isUpdating, isLoadingNewList } =
    useListsAttributesContext()
  const { ListsAttributesSettings, requiredVersion } = useListsModuleContext()

  // Use nameTemplate and onUpdateNameTemplate from ListItemsDataContext
  let nameTemplateData = {
    nameTemplate: undefined as string | undefined,
    onUpdateNameTemplate: (_val: string | undefined) => {},
  }
  try {
    const listItemsData = useListItemsDataContext()
    nameTemplateData = {
      nameTemplate: listItemsData.nameTemplate,
      onUpdateNameTemplate: listItemsData.onUpdateNameTemplate,
    }
  } catch (e) {
    // might not be within provider
  }

  const { nameTemplate, onUpdateNameTemplate } = nameTemplateData

  const onSuccess = (message: string) => {
    toast.success(message)
  }
  const onError = (error: string) => {
    toast.error(error)
  }

  return (
    <ProjectTableSettings
      extraColumns={extraColumns}
      hiddenColumns={['folder']}
      highlighted={highlightedSetting}
      hiddenSettings={['group-by']}
      hideSortBy={isReview}
      settings={[
        {
          id: 'list_attributes',
          title: 'List attributes',
          icon: 'text_fields',
          preview: listAttributes.length,
          component: (
            <ListsAttributesSettings
              listAttributes={listAttributes}
              entityAttribFields={entityAttribFields}
              updateAttributes={updateAttributes}
              isUpdating={isUpdating}
              isLoadingNewList={isLoadingNewList}
              onGoTo={onGoTo}
              onSuccess={onSuccess}
              onError={onError}
              confirmDelete={confirmDelete}
              requiredVersion={requiredVersion.settings}
            />
          ),
        },
        {
          id: 'name-template',
          title: 'Name template',
          icon: 'title',
          component: <NameTemplateSetting value={nameTemplate} onChange={onUpdateNameTemplate} />,
        },
      ]}
      scope={selectedList?.entityType}
    />
  )
}
