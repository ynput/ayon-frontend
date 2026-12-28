import { FC, useRef, useLayoutEffect, useState } from 'react'
import styled from 'styled-components'
import { createPortal } from 'react-dom'

export const BLOCK_DIALOG_CLOSE_CLASS = 'block-dialog-close'

const StyledPopUp = styled.div`
  position: fixed;
  z-index: 310;
  overflow: hidden;
  display: flex;
  flex-direction: column;
`

type Position = {
  top: number
  left?: number
  right?: number
  showAbove?: boolean
}

export interface LinksManagerDialogProps {
  isEditing: boolean
  anchorId: string
  containerClassName?: string
  onClose?: () => void
  children?: React.ReactNode
  /** When true, dialog width matches the anchor cell width exactly (no 400px minimum). */
  matchAnchorWidth?: boolean
  /** Handle outside clicks before the table does, so onClose runs before another cell starts editing. */
  closeBeforeTableClick?: boolean
}

export const CellEditingDialog: FC<LinksManagerDialogProps> = ({
  isEditing,
  anchorId,
  containerClassName = 'table-container',
  onClose,
  children,
  matchAnchorWidth,
  closeBeforeTableClick,
}) => {
  const popupRef = useRef<HTMLDivElement>(null)

  const [position, setPosition] = useState<Position | null>(null)
  const [maxWidth, setMaxWidth] = useState<number | undefined>(undefined)
  const [maxHeight, setMaxHeight] = useState<number | undefined>(undefined)

  // get the cell element based on the cellId
  const anchorElement = document.getElementById(anchorId)
  const tableContainer = anchorElement?.closest(`.${containerClassName}`)

  const updatePosition = () => {
    if (!isEditing) return

    if (!anchorElement || !tableContainer) {
      // if the anchor element is not found, position in the center of the screen
      setPosition({
        top: window.innerHeight / 2,
        left: window.innerWidth / 2,
        showAbove: false,
      })
      setMaxWidth(undefined)
      setMaxHeight(undefined)
      return
    }

    const cellRect = anchorElement.getBoundingClientRect()

    const containerRect = tableContainer.getBoundingClientRect()
    const containerRight = containerRect.right
    const containerToRightOfScreen = window.innerWidth - containerRect.right

    const screenPadding = 24
    const minHeightThreshold = 250
    const minWidthThreshold = 400
    const maxMaxHeight = 600
    const screenWidth = window.innerWidth
    const screenHeight = window.innerHeight

    // Check if we have enough space to the right of the cell
    const spaceToRight = containerRight - cellRect.left
    let position: { left?: number; right?: number } = {}
    let dialogWidth = minWidthThreshold

    if (matchAnchorWidth) {
      // Match the anchor cell width, but at least minWidthThreshold
      position.left = cellRect.left
      dialogWidth = Math.max(minWidthThreshold, cellRect.width)
    } else if (spaceToRight < minWidthThreshold) {
      // Not enough space to the right, anchor to the right side of the cell
      const spaceToLeft = cellRect.right - screenPadding
      if (spaceToLeft >= minWidthThreshold) {
        // Anchor to the right side of the cell
        position.right = Math.max(
          screenWidth - cellRect.right,
          screenPadding + containerToRightOfScreen,
        )
      } else {
        // Not enough space on either side, center and use available width
        position.left = screenPadding
        dialogWidth = screenWidth - 2 * screenPadding
      }
    } else {
      // Enough space to the right, position normally
      position.left = cellRect.left
      dialogWidth = Math.max(minWidthThreshold, spaceToRight)
    }

    // Clamp horizontal position so the dialog stays within the table container
    const minLeft = containerRect.left
    const maxRight = containerRect.right

    if (position.left !== undefined) {
      // If dialog overflows right edge of container, shift it left
      if (position.left + dialogWidth > maxRight) {
        position.left = Math.max(minLeft, maxRight - dialogWidth)
      }
      // Ensure it doesn't go past left edge of container
      position.left = Math.max(minLeft, position.left)
    }
    if (position.right !== undefined) {
      // Clamp so dialog doesn't overflow left edge of container
      const rightFromScreen = screenWidth - maxRight
      if (position.right + dialogWidth > screenWidth - minLeft) {
        position.right = Math.max(rightFromScreen, screenWidth - minLeft - dialogWidth)
      }
      position.right = Math.max(rightFromScreen, position.right)
    }

    setMaxWidth(dialogWidth)

    const spaceBelow = screenHeight - cellRect.bottom - screenPadding
    const spaceAbove = cellRect.top - screenPadding
    let top: number
    let showAbove = false
    let availableHeight: number

    if (spaceBelow < minHeightThreshold && spaceAbove > spaceBelow) {
      showAbove = true
      top = cellRect.top - 4
      availableHeight = spaceAbove - 4
    } else {
      top = cellRect.bottom + 4
      availableHeight = spaceBelow - 4
    }

    // Set max height to prevent dialog from going off screen
    setMaxHeight(Math.min(Math.max(200, availableHeight), maxMaxHeight)) // Minimum 200px height

    setPosition({
      top,
      ...position,
      showAbove,
    })
  }

  useLayoutEffect(() => {
    updatePosition()
  }, [isEditing, anchorElement, matchAnchorWidth])

  // watch for when the tableContainer width changes
  useLayoutEffect(() => {
    if (tableContainer) {
      const resizeObserver = new ResizeObserver(() => {
        updatePosition()
      })
      resizeObserver.observe(tableContainer)
      return () => resizeObserver.disconnect()
    }
  }, [tableContainer, anchorElement])

  // close the dialog when clicking outside of it
  useLayoutEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement

      // When the dialog opens, React may re-render the cell content
      // synchronously during the same mousedown event, detaching the original
      // target from the DOM. In that case anchorElement.contains(target) would
      // wrongly return false and close the dialog immediately. Skip detached
      // targets to avoid this.
      if (!target.isConnected) return

      if (
        popupRef.current &&
        !popupRef.current.contains(target) &&
        anchorElement &&
        !anchorElement.contains(target) &&
        // check we are not clicking inside the EntityPickerDialog
        !target.closest('.entity-picker-dialog') &&
        // check we are not clicking on the dialog backdrop
        !target.querySelector('.entity-picker-dialog') &&
        // check we are not clicking inside another dialog
        !target.closest('dialog') &&
        // check we are not clicking inside a dropdown
        !target.closest('.dropdown') &&
        !target.closest('.p-dialog-mask') &&
        !target.closest('.p-datepicker') &&
        !target.closest('.' + BLOCK_DIALOG_CLOSE_CLASS)
      ) {
        // Blur active element first so inputs can commit their values before unmount
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur()
        }
        onClose?.()
      }
    }

    const capture = !!closeBeforeTableClick
    document.addEventListener('mousedown', handleClickOutside, capture)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside, capture)
    }
  }, [onClose, anchorElement, closeBeforeTableClick])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    // check we are not inside an input or textarea
    const target = e.target as HTMLElement
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) {
      return
    }

    // close dialog on escape
    if (e.key === 'Escape') {
      e.stopPropagation()
      onClose?.()
    }
  }

  if (!isEditing) return null
  return createPortal(
    <StyledPopUp
      ref={popupRef}
      style={{
        top: position?.top,
        left: position?.left,
        right: position?.right,
        ...(position?.showAbove && { transform: 'translateY(-100%)' }),
        visibility: position ? 'visible' : 'hidden',
        ...(matchAnchorWidth && maxWidth ? { width: `${maxWidth}px` } : {}),
        maxWidth: maxWidth ? `${maxWidth}px` : 'none',
        maxHeight: maxHeight ? `${maxHeight}px` : 'none',
      }}
      className="links-widget-popup block-shortcuts"
      onKeyDown={handleKeyDown}
    >
      {children}
    </StyledPopUp>,
    document.body,
  )
}
