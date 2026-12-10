import { PropsWithChildren, useCallback, useState } from 'react'
import { HelpContext } from './HelpContext'
import { KeyboardShortcut, ShortcutsSection, ShortcutsSectionID } from './model'

export const SECTION_ID_GENERAL = 'general'

const generalSection: ShortcutsSection = { id: SECTION_ID_GENERAL, label: 'General', shortcuts: [] }

const serialiseShortcutMapping = (s: KeyboardShortcut) =>
  [
    // falling back to Space means the resulting string will have a placeholder in place of an empty mapping
    // so that a shortcut with `{ shiftKeys: ['g'] }` isn't serialised the same as `{ altKeys: ['g'] }`
    ...(s.keys ?? ' '),
    ...(s.shiftKeys ?? ' '),
    ...(s.ctrlKeys ?? ' '),
    ...(s.metaKeys ?? ' '),
    ...(s.altKeys ?? ' '),
    ...(s.ctrlShiftKeys ?? ' '),
  ].join()

const shortcutsEqual = (s1: KeyboardShortcut, s2: KeyboardShortcut) => {
  return serialiseShortcutMapping(s1) === serialiseShortcutMapping(s2)
}

// Provides a HelpContext allowing UI components to register keyboard shorcuts
// to be displayed in the HelpDialog.
export function HelpProvider({ children }: PropsWithChildren) {
  const [sections, setSections] = useState<ShortcutsSection[]>([generalSection])
  const [dialogOpen, setDialogOpen] = useState(false)

  const openDialog = useCallback(() => setDialogOpen(true), [])
  const closeDialog = useCallback(() => setDialogOpen(false), [])

  const registerSection = useCallback((section: ShortcutsSection) => {
    setSections((old) => {
      if (old.some((s) => s.id === section.id)) {
        console.error(`[HelpProvider] section with ID '${section.id}' already exists`)
        return old
      }

      return [...old, section]
    })
  }, [])

  const registerShortcut = useCallback(
    (shortcut: KeyboardShortcut, sectionID?: ShortcutsSectionID) => {
      setSections((old) => {
        const sectionIndex = sectionID ? old.findIndex((s) => s.id === sectionID) : 0

        const section = old.at(sectionIndex)
        if (!section) {
          console.error(`[HelpProvider] section with ID '${sectionID}' not found`)
          return old
        }

        if (section.shortcuts.some((s) => shortcutsEqual(s, shortcut))) {
          console.error(
            `[HelpProvider] shortcut with mapping ${serialiseShortcutMapping(
              shortcut,
            )} already registered`,
            shortcut,
          )
          return old
        }

        return old.with(sectionIndex, {
          ...section,
          shortcuts: [...section.shortcuts, shortcut],
        })
      })
    },
    [],
  )

  return (
    <HelpContext.Provider
      value={{ sections, dialogOpen, openDialog, closeDialog, registerSection, registerShortcut }}
    >
      {children}
    </HelpContext.Provider>
  )
}
