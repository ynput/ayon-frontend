import type { CSSProperties, ReactNode } from 'react'
import styled from 'styled-components'
import { Button } from '@ynput/ayon-react-components'

export interface AttributeEditorPanelProps {
  // the attribute's title, or what is selected
  title: string
  description?: string
  // before the close button: delete, a menu of more actions
  headerActions?: ReactNode
  // no close button without it
  onClose?: () => void
  ariaLabel?: string
  className?: string
  style?: CSSProperties
  children: ReactNode
}

/** The side panel the selected attribute is edited in: a header bar with its actions and a
 * scrolling body for the form. */
export const AttributeEditorPanel = ({
  title,
  description,
  headerActions,
  onClose,
  ariaLabel = 'Attribute editor',
  className,
  style,
  children,
}: AttributeEditorPanelProps) => (
  <Panel aria-label={ariaLabel} className={className} style={style}>
    <Header>
      <HeaderCopy>
        <Title>{title}</Title>
        {description && <Description>{description}</Description>}
      </HeaderCopy>
      <HeaderActions>
        {headerActions}
        {onClose && (
          <Button
            icon="close"
            variant="text"
            data-tooltip="Close"
            aria-label="Close"
            onClick={onClose}
          />
        )}
      </HeaderActions>
    </Header>
    <Body>{children}</Body>
  </Panel>
)

const Panel = styled.aside`
  display: flex;
  flex-direction: column;
  min-width: 0;
  height: 100%;
  overflow: hidden;
  border-radius: var(--border-radius-m);
  background-color: var(--md-sys-color-surface-container-low);
`

const Header = styled.header`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--base-gap-small);
  padding: var(--padding-s);
  background-color: var(--md-sys-color-surface-container-lowest);
  box-shadow: inset 0 -1px 0 0 var(--md-sys-color-surface-container);
`

const HeaderCopy = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  padding: 4px;
`

const Title = styled.h2`
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--md-sys-color-on-surface);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

const Description = styled.div`
  font-size: 11px;
  color: var(--md-sys-color-on-surface-variant);
`

const HeaderActions = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
`

const Body = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--base-gap-large);
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: var(--padding-m);
`
