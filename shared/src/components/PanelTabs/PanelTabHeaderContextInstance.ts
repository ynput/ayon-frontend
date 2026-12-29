import { createContext, useContext } from 'react'

export interface PanelTabHeaderSlots {
  menu: HTMLElement | null
  search: HTMLElement | null
  extra: HTMLElement | null
  /** the addon has a search bar (`has`) and filters set in it (`active`) */
  setSearchState: (state: TabSearchState) => void
}

export interface TabSearchState {
  has: boolean
  active: boolean
}

// set around an addon tab: the elements its header items render into
export const PanelTabHeaderSlotsContext = createContext<PanelTabHeaderSlots | null>(null)
export const usePanelTabHeaderSlots = () => useContext(PanelTabHeaderSlotsContext)
