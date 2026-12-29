// The feed header's filter toggles, next to its search button. They set the same filter as the
// search bar, which shows them as chips.
import type { ChecklistCount, QueryFilter } from '@shared/api'
import { hasQuickFilter, toggleQuickFilter } from '../helpers/quickFilters'
import { HeaderButton } from './FeedHeaderItems'

const QUICK_FILTERS = [
  { key: 'checklists', label: 'Checklists', icon: 'check_circle' },
  { key: 'comments', label: 'Comments', icon: 'chat' },
] as const

interface FeedQuickFiltersProps {
  filter: QueryFilter
  onChange: (filter: QueryFilter) => void
  checklistCount?: ChecklistCount
}

export const FeedQuickFilters = ({ filter, onChange, checklistCount }: FeedQuickFiltersProps) =>
  QUICK_FILTERS.map(({ key, label, icon }) => (
    <HeaderButton
      key={key}
      icon={icon}
      label={
        key === 'checklists' && checklistCount?.total
          ? `${checklistCount.checked}/${checklistCount.total}`
          : undefined
      }
      variant="text"
      selected={hasQuickFilter(filter, key)}
      className="quick-action"
      data-tooltip={label}
      data-tooltip-delay={0}
      aria-label={label}
      aria-pressed={hasQuickFilter(filter, key)}
      onClick={() => onChange(toggleQuickFilter(filter, key))}
    />
  ))
