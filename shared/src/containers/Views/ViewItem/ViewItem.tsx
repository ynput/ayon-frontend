import { forwardRef, ReactNode } from 'react'
import * as Styled from './ViewItem.styled'
import clsx from 'clsx'
import { getPlatformShortcutKey, KeyMode } from '@shared/util'
import { confirmDialog } from '@shared/components/ConfirmDialog'
import { useViewsContext } from '../context'

export interface ViewItem {
  id: string
  label: string
  startContent?: ReactNode
  endContent?: ReactNode
  isSelected?: boolean
  isEditable?: boolean
  isSaveable?: boolean // can this be saved from working view (shows little save button)
  highlighted?: 'save' | 'edit' // highlights a button
  onEdit?: (e: React.MouseEvent<HTMLButtonElement>, viewId: string) => void
  onSave?: (e: React.MouseEvent<HTMLButtonElement>, viewId: string) => void // saves the view settings from selected view
  onResetView?: (e: React.MouseEvent<HTMLButtonElement>) => void // resets working view
  /** a saved view that can be pinned as a tab */
  pin?: { pinned: boolean; onToggle: () => void; hint?: string }
  onClick?: (e: React.MouseEvent<HTMLLIElement>) => void
}

export interface ViewMenuItemProps
  extends Omit<React.LiHTMLAttributes<HTMLLIElement>, 'id'>,
    ViewItem {}

export const ViewItem = forwardRef<HTMLLIElement, ViewMenuItemProps>(
  (
    {
      id,
      label,
      startContent,
      endContent,
      isSelected,
      isEditable,
      isSaveable,
      highlighted,
      onEdit,
      onSave,
      onResetView,
      pin,
      className,
      ...props
    },
    ref,
  ) => {
    const { viewAlias } = useViewsContext()

    const handleSave = (e: React.MouseEvent<HTMLButtonElement>, requireConfirm: boolean) => {
      // prevent selecting the view when clicking save
      e.stopPropagation()
      if (requireConfirm) {
        // first validate we actually want to save by asking user to confirm
        confirmDialog({
          message: `Save current ${viewAlias} settings and overwrite this ${viewAlias}?`,
          header: 'Confirm save',
          accept: () => onSave && onSave(e, id),
        })
      } else {
        onSave && onSave(e, id)
      }
    }

    return (
      <Styled.ViewItem
        {...props}
        id={id}
        className={clsx(className, { selected: isSelected })}
        ref={ref}
      >
        {startContent && startContent}
        <span className="label">{label}</span>
        {/* Reset button (e.g., for working view) - shows if handler is provided */}
        {onResetView && (
          <Styled.ActionButton
            icon="restart_alt"
            variant="text"
            className="reset"
            onClick={onResetView}
            data-tooltip="Reset to Default"
            data-shortcut={getPlatformShortcutKey('0', [KeyMode.Shift, KeyMode.Ctrl])}
          />
        )}
        {isEditable && isSaveable && !isSelected && (
          <Styled.ActionButton
            icon="save"
            variant="text"
            className={clsx('save', { active: highlighted === 'save' })}
            onClick={(e) => handleSave(e, highlighted !== 'save')}
            data-tooltip={`Save ${viewAlias} settings from current ${viewAlias}`}
          />
        )}
        {pin && (
          <Styled.ActionButton
            variant="text"
            icon="keep"
            className={clsx('pin', { pinned: pin.pinned })}
            onClick={(e) => {
              // pinning doesn't select the view
              e.stopPropagation()
              pin.onToggle()
            }}
            data-tooltip={`${pin.pinned ? 'Unpin tab' : 'Pin as tab'}${
              pin.hint ? ` (${pin.hint})` : ''
            }`}
            aria-label={pin.pinned ? 'Unpin tab' : 'Pin as tab'}
          />
        )}
        {isEditable && onEdit && (
          <Styled.ActionButton
            variant="text"
            icon="more_horiz"
            className={clsx('more', { active: highlighted === 'edit' })}
            onClick={(e) => onEdit(e, id)}
            data-tooltip={`Edit ${viewAlias}`}
          />
        )}
        {endContent && endContent}
      </Styled.ViewItem>
    )
  },
)

ViewItem.displayName = 'ViewItem'
