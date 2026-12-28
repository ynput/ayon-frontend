import { useHelpContext, type KeyboardShortcut } from '../../context/help'
import { Icon, ShortcutTag } from '@ynput/ayon-react-components'
import {
  Container,
  Heading,
  Heading2,
  HelpSection,
  HelpSections,
  SearchWrapper,
  ShortcutsList,
} from './HelpDialog.styled'
import { useMemo, useState } from 'react'
import { SimpleSearchField } from '../SimpleSearchField'
import { getPlatformShortcutKey, KeyMode } from '@shared/util'

const keyToCharacter = (k: string) => {
  switch (k) {
    case 'ArrowUp':
      return '↑'
    case 'ArrowDown':
      return '↓'
    case 'ArrowLeft':
      return '←'
    case 'ArrowRight':
      return '→'
    case 'Backspace':
      return '⌫'
    case 'Delete':
      return 'DEL'
    case 'Scroll':
      return '⇳'
    case 'Space':
      return '␣'
    default:
      return k
  }
}

const getShortcutDisplayParts = (shortcut: KeyboardShortcut): JSX.Element[] => {
  const keys = shortcut.keys?.map((k) => keyToCharacter(k).toUpperCase()) ?? []

  const shiftKeys =
    shortcut.shiftKeys?.map((k) =>
      getPlatformShortcutKey(keyToCharacter(k).toUpperCase(), [KeyMode.Shift]),
    ) ?? []
  const ctrlKeys =
    shortcut.ctrlKeys?.map((k) =>
      getPlatformShortcutKey(keyToCharacter(k).toUpperCase(), [KeyMode.Ctrl]),
    ) ?? []
  const altKeys =
    shortcut.altKeys?.map((k) =>
      getPlatformShortcutKey(keyToCharacter(k).toUpperCase(), [KeyMode.Alt]),
    ) ?? []
  const ctrlShiftKeys =
    shortcut.ctrlShiftKeys?.map((k) =>
      getPlatformShortcutKey(keyToCharacter(k).toUpperCase(), [KeyMode.Ctrl, KeyMode.Shift]),
    ) ?? []

  const allParts = [...keys, ...shiftKeys, ...ctrlKeys, ...altKeys, ...ctrlShiftKeys]

  return allParts.map((p, index) => (
    <kbd key={index}>
      <ShortcutTag>{p}</ShortcutTag>
    </kbd>
  ))
}

const createShortcutsFilter = (searchTerm: string) => (shortcut: KeyboardShortcut) => {
  return shortcut.description
    .toLowerCase()
    .replace(/\s/g, '')
    .includes(searchTerm.toLowerCase().replace(/\s/g, ''))
}

// Renders a Help Dialog showing keyboard shortcuts provided by the HelpContext.
// Includes a search field that filters the shortcuts.
export function HelpDialog() {
  const { sections, dialogOpen, closeDialog } = useHelpContext()
  const [searchTerm, setSearchTerm] = useState('')

  const filteredSections = useMemo(() => {
    const filter = createShortcutsFilter(searchTerm)
    return sections.map((section) => ({ ...section, shortcuts: section.shortcuts.filter(filter) }))
  }, [sections, searchTerm])

  return (
    <>
      <Container
        isOpen={dialogOpen}
        onClose={() => closeDialog()}
        size="lg"
        header={
          <Heading>
            <Icon icon="help" /> Storyboards help
          </Heading>
        }
      >
        <Heading2>Keyboard shortcuts</Heading2>
        <SearchWrapper>
          <SimpleSearchField
            value={searchTerm}
            onChange={(value) => setSearchTerm(value)}
            placeholder="Search shortcuts"
          />
        </SearchWrapper>
        <HelpSections>
          {filteredSections.map((section, index) => (
            <HelpSection key={section.label + index}>
              <h3>{section.label}</h3>
              <ShortcutsList>
                {section.shortcuts.map((shortcut, index) => (
                  <tr key={index}>
                    <th>{shortcut.description}</th>
                    <td>{getShortcutDisplayParts(shortcut)}</td>
                  </tr>
                ))}
              </ShortcutsList>
            </HelpSection>
          ))}
        </HelpSections>
      </Container>
    </>
  )
}
