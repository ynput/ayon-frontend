import React, { RefObject, useContext } from 'react'
import { Icon, ShortcutTag } from '@ynput/ayon-react-components'
import './ContextMenu.scss'
import clsx from 'clsx'
import type { ContextMenuModelItem } from './ContextMenuPopup'
import type { PowerpackFeature } from '@shared/context'
import { PowerpackContext } from '@shared/context/powerpack/PowerpackContextInstance'

export interface CommandEvent {
  originalEvent: React.MouseEvent
  item: {
    label: string
    command: (event: CommandEvent) => void
    shortcut?: string
  }
}

export interface ContextMenuItemProps {
  icon?: string
  iconFilled?: boolean
  label?: string
  shortcut?: string
  command?: (event: CommandEvent) => void
  children?: React.ReactNode
  contextMenuRef: RefObject<{ hide: () => void }>
  disabled?: boolean
  hidden?: boolean
  items?: any[]
  submenu?: ContextMenuModelItem['submenu']
  className?: string
  isSave?: boolean
  danger?: boolean
  developer?: boolean
  style?: React.CSSProperties
  powerFeature?: PowerpackFeature
  powerLicense?: boolean // This should be passed from the context or props
  onPowerClick?: (feature: PowerpackFeature) => void // Function to handle power feature click
  [key: string]: any // For any additional props
}

const ContextMenuItem: React.FC<ContextMenuItemProps> = ({
  icon,
  iconFilled,
  label,
  shortcut,
  command,
  children,
  contextMenuRef,
  disabled,
  hidden,
  items,
  submenu,
  className,
  isSave,
  danger,
  developer,
  powerFeature, // if the feature requires a Powerpack license
  powerLicense, // if the user has a Powerpack license
  onPowerClick, // callback to handle when they do not have a license and click the power feature
  ...props
}) => {
  // read here too: a menu that opened during the license check keeps the props of that moment
  const powerpack = useContext(PowerpackContext)
  // not locked while the license is checked
  const isLocked =
    !!powerFeature && !powerLicense && !powerpack?.powerLicense && !powerpack?.isLoading

  if (hidden) return null

  const onCommand = (e: React.MouseEvent) => {
    // it only opens its sub-menu (ContextMenuPopup)
    if (submenu) return e.preventDefault()

    // hide the context menu
    contextMenuRef.current?.hide()
    e.preventDefault()

    if (isLocked && onPowerClick) {
      // we don't want to execute the command if the feature is not available
      onPowerClick(powerFeature)
      return
    }

    command?.({
      originalEvent: e,
      item: {
        label: label || '',
        command: command || (() => {}),
        shortcut,
      },
    })
  }

  const noItems = items && items.length === 0

  return (
    <a
      className={clsx(
        'context-menu-link',
        {
          disabled: disabled || noItems,
          danger,
          developer,
          save: isSave,
        },
        className,
      )}
      role="menuitem"
      href="#"
      onClick={onCommand}
      style={{
        ...props?.style,
      }}
      {...props}
    >
      {icon && <Icon icon={icon as any} filled={iconFilled} />}
      {label && (
        <span
          className="context-menu-label"
          style={{
            whiteSpace: 'nowrap',
          }}
        >
          {label}
        </span>
      )}
      {children}
      {shortcut && (
        <div className="menu-shortcut">
          <ShortcutTag>{shortcut}</ShortcutTag>
        </div>
      )}
      {isLocked && (
        <Icon
          icon="bolt"
          style={{
            marginLeft: 'auto',
            paddingLeft: '1rem',
            fontSize: '1.5rem',
          }}
        />
      )}

      {(!!items?.length || submenu) && (
        <Icon
          icon="chevron_right"
          style={{
            marginLeft: 'auto',
            fontSize: '1.5rem',
          }}
        />
      )}
    </a>
  )
}

export default ContextMenuItem
