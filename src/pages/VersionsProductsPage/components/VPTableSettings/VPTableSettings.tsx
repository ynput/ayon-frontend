import { FC } from 'react'
import { ProjectTableSettings, SettingConfig } from '@shared/components'
import { SizeSlider } from '@shared/components'
import { useVPViewsContext } from '../../context/VPViewsContext'
import VPTableSortingSetting from './VPTableSortingSetting'
import { FeaturedVersionOrder, FEATURED_VERSION_TYPES } from '@shared/components'
import { useProjectTableContext } from '@shared/containers'
import NameTemplateSetting from '@shared/components/ProjectTableSettings/NameTemplateSetting'

export interface VPTableSettingsProps {}

export const VPTableSettings: FC<VPTableSettingsProps> = ({}) => {
  const {
    gridHeight,
    onUpdateGridHeight,
    onUpdateGridHeightWithPersistence,
    sortBy,
    sortDesc,
    onUpdateSorting,
    featuredVersionOrder,
    onUpdateFeaturedVersionOrder,
    nameTemplate,
    onUpdateNameTemplate,
  } = useVPViewsContext()

  const { attribFieldsScoped } = useProjectTableContext()

  const extraColumns = [
    {
      value: 'author',
      label: 'Author',
    },
    {
      value: 'version',
      label: 'Version',
    },
    {
      value: 'productBaseType',
      label: 'Product base type',
    },
    {
      value: 'taskType',
      label: 'Task type',
    },
    {
      value: 'taskLabel',
      label: 'Task label',
    },
  ]

  const extraSettings: SettingConfig[] = [
    {
      id: 'grid-size',
      component: (
        <SizeSlider
          value={gridHeight}
          onChange={onUpdateGridHeight}
          onChangeComplete={onUpdateGridHeightWithPersistence}
          title="Grid size"
          id="grid-size-slider"
          min={90}
          max={300}
          step={10}
        />
      ),
    },
    {
      id: 'sort-by',
      component: (
        <VPTableSortingSetting
          sortBy={sortBy}
          sortDesc={sortDesc}
          attributes={attribFieldsScoped}
          onUpdateSorting={onUpdateSorting}
        />
      ),
    },
    {
      id: 'featured-version-order',
      title: 'Featured version',
      icon: 'layers',
      preview:
        FEATURED_VERSION_TYPES.find((option) => option.value === featuredVersionOrder[0])?.short ||
        '',
      component: (
        <FeaturedVersionOrder
          value={featuredVersionOrder}
          onChange={onUpdateFeaturedVersionOrder}
        />
      ),
    },
    {
      id: 'name-template',
      title: 'Name template',
      icon: 'title',
      component: <NameTemplateSetting value={nameTemplate} onChange={onUpdateNameTemplate} />,
    },
  ]

  return (
    <ProjectTableSettings
      extraColumns={extraColumns}
      settings={extraSettings}
      includeLinks={false}
      scope="version"
      order={[
        'columns',
        'group-by',
        'featured-version-order',
        'name-template',
        'sort-by',
        'row-height',
        'grid-size',
      ]}
    />
  )
}
