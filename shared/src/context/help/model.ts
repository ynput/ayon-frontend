export type KeyboardShortcut = {
  description: string
  action: () => void
  keys?: string[]
  shiftKeys?: string[]
  altKeys?: string[]
  metaKeys?: string[]
  ctrlKeys?: string[]
  ctrlShiftKeys?: string[]
}

export type ShortcutsSectionID = string
export type ShortcutsSection = {
  id: ShortcutsSectionID
  label: string
  shortcuts: KeyboardShortcut[]
}
