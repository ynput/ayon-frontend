import { OnSliceTypeChange } from './context/slicer'
import type { SimpleTableRow } from '@shared/containers/SimpleTable/SimpleTable.types'
import { RowSelectionState } from '@tanstack/react-table'
import { ExpandedState } from '@tanstack/react-table'
import { Filter, FilterValue } from '@ynput/ayon-react-components'
import type { QueryFilter } from '@shared/containers/ProjectTreeTable/types/operations'
export type SliceType =
  | 'hierarchy'
  | 'assignees'
  | 'status'
  | 'type'
  | 'taskType'
  | 'entityList'
  | string

// panel id doubles as the slice type: a dimension may only appear in one panel
export interface SlicePanel {
  id: string
  sliceType: SliceType
}

// view settings are an untyped dict on the server; slicer keys are declared FE-side
export interface SlicerViewSettings {
  sliceType?: SliceType
  sliceTypes?: SliceType[]
  collapsedSliceTypes?: SliceType[]
  // keyed by slice type, so each dimension keeps its own sort
  sliceSorts?: Record<SliceType, SliceSort>
  // the folder tree's filter (e.g. the shots with a cut order)
  hierarchyFilter?: QueryFilter
  // hides value rows whose count badge is 0, in every panel
  hideEmptySliceRows?: boolean
}

export interface SliceSort {
  by: string
  desc: boolean
}

export interface SliceFilter extends Filter {
  values: FilterValue[]
}

export type FilterBySliceData = {
  filter: SliceFilter | null
}

export interface SliceTypeField {
  value: SliceType
  label?: string
  icon?: string
}

export interface SlicerTableProps {
  data: SimpleTableRow[]
  isLoading: boolean
  isExpandable?: boolean // show expand/collapse icons
  sliceId: string
  globalFilter: string
}

export interface SliceData {
  getData: () => Promise<SimpleTableRow[] | undefined>
  isLoading: boolean
  isExpandable: boolean
  noValue?: boolean
  hasValue?: boolean
  isAttribute?: boolean
}

export interface Slice {
  data: SimpleTableRow[]
  isExpandable: boolean
}

export type SliceMap = Map<string, SimpleTableRow>

export interface TableData {
  sliceOptions: SliceTypeField[]
  table: Slice
  sliceMap: SliceMap
  isLoading: boolean
  sliceType: SliceType
  handleSliceTypeChange: OnSliceTypeChange
}

export interface PinnedSlice {
  sliceType: SliceType
  rowSelection: RowSelectionState
  expanded: ExpandedState
}
