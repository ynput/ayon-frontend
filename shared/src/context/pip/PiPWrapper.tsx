import React, { FC } from 'react'
import { usePiPWindow } from './PiPContextInstance'
import PiPWindow from './PiPWindow'
import { PiPFallbackPanel } from './PiPFallbackPanel'

export interface PiPWrapperProps {
  children: React.ReactNode
}

export const PiPWrapper: FC<PiPWrapperProps> = ({ children }) => {
  const { pipWindow, pipId, isSupported } = usePiPWindow()

  // attach pipId to id of children
  const pipChildren =
    pipId && React.isValidElement<{ id?: string }>(children)
      ? React.cloneElement(children, { id: pipId })
      : children

  // open in a floating panel where the browser has no document picture-in-picture
  if (!isSupported && pipId) {
    return <PiPFallbackPanel>{pipChildren}</PiPFallbackPanel>
  }

  return (
    pipWindow && (
      <PiPWindow pipWindow={pipWindow}>
        <div className="pipRoot">{pipChildren}</div>
      </PiPWindow>
    )
  )
}
