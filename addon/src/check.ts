// @ynput/ayon-addon/check: the host's manifest rules without React, for tools
// (`ayon-addon check`, `ayon-addon slots`).
export {
  checkManifest,
  checkSlotDeclarations,
  formatSkipped,
  formatSkippedDeclaration,
  ID_PATTERN,
} from './validate'
export type {
  DeclarationCheck,
  DeclaredSlot,
  ManifestCheck,
  SkippedContribution,
  SkippedDeclaration,
} from './validate'
export {
  BUILT_IN_SIDEBAR_GROUPS,
  checkSidebarGroups,
  formatSkippedSidebarGroup,
  sidebarGroupOwner,
  unresolvedSidebarGroup,
} from './sidebarGroups'
export type {
  DeclaredSidebarGroup,
  SidebarGroup,
  SidebarGroupCheck,
  SkippedSidebarGroup,
} from './sidebarGroups'
export { EXPOSURE, EXPOSURE_RANGE } from './exposure'
export { SLOTS } from './slots'
export type { SlotDeclaration, SlotDefinition, SlotExample } from './slots'
export { exampleFields, exampleSnippet, SLOT_EXAMPLES } from './slotExamples'
export type { ExampleSource } from './slotExamples'
export { SLOT_DOCS } from './slotDocs'
export type { SlotDoc } from './slotDocs'
