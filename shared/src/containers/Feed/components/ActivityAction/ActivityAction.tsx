import { FC, ReactNode } from 'react'
import styled from 'styled-components'
import { Icon } from '@ynput/ayon-react-components'
import type { ActionRefType } from '@shared/components/MarkdownEditor'
import type { Status } from '../../../ProjectTreeTable/types/project'

// matches the action chip of the editor (`.md-action` in MarkdownEditor.styled.ts)
const StyledAction = styled.span<{ $color: string }>`
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 0 6px 0 4px;
  border-radius: var(--border-radius-m);
  background-color: color-mix(in srgb, ${({ $color }) => $color} 20%, transparent);
  font-weight: 500;
  white-space: nowrap;
  vertical-align: bottom;

  &,
  .icon {
    color: ${({ $color }) => $color};
  }

  .icon {
    font-size: 16px;
    font-variation-settings: 'FILL' 1, 'wght' 300, 'GRAD' 300, 'opsz' 20;
  }
`

interface ActivityActionProps {
  type: ActionRefType
  value: string
  statuses?: Status[]
  children?: ReactNode
}

// An action of a comment, e.g. the status it changed to: `[Approved](status:Approved)`
const ActivityAction: FC<ActivityActionProps> = ({ type, value, statuses = [], children }) => {
  const status = type === 'status' ? statuses.find((s) => s.name === value) : undefined
  const color = status?.color || 'var(--md-sys-color-primary)'
  const tooltip = type === 'status' ? `Set status to ${value}` : undefined

  return (
    <StyledAction
      $color={color}
      className={`action action-${type}`}
      data-tooltip={tooltip}
      data-tooltip-delay={0}
    >
      {status?.icon && <Icon icon={status.icon} />}
      {children || value}
    </StyledAction>
  )
}

export default ActivityAction
