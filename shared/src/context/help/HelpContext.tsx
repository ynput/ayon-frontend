import { createContext, useContext } from 'react'
import { ShortcutsSectionID, ShortcutsSection, KeyboardShortcut } from './model'

export type HelpContextType = {
  sections: ShortcutsSection[]
  dialogOpen: boolean
  openDialog: () => void
  closeDialog: () => void
  // adds a section to keyboard shortcuts in the dialog
  registerSection: (section: ShortcutsSection) => void
  // adds a shortcut to the help dialog, optionally adding it to a particular section
  // if `section` is not provided, the shortcut ends up in the "General" section.
  registerShortcut: (shortcut: KeyboardShortcut, section?: ShortcutsSectionID) => void
}

export const HelpContext = createContext<HelpContextType>({
  sections: [],
  dialogOpen: false,
  openDialog: () => {},
  closeDialog: () => {},
  registerSection: () => {},
  registerShortcut: () => {},
})

export const useHelpContext = () => {
  const context = useContext(HelpContext)
  if (!context) {
    throw new Error('useHelpContext must be used within a HelpProvider')
  }
  return context
}
