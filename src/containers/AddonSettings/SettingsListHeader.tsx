// @ts-ignore
import sh from 'searchhash'

import SearchDropdown from '@components/SearchDropdown/SearchDropdown'
import { SearchField } from '@components/SearchInput/SearchInput.styled'
import { Button, Icon, Spacer, Toolbar } from '@ynput/ayon-react-components'
import { useEffect, useState } from 'react'
import { escapeRegExp } from 'lodash'
import styled from 'styled-components'
import { $Any } from '@types'
import { generateResultsAndFilterIds } from './searchTools'

// the shared search field look around the dropdown search; the icon sits above its raised input
const SettingsSearchField = styled(SearchField)`
  width: 100%;

  .search-icon {
    z-index: 11;
  }
`

type AddonData = {
  name: string
  version: string
  variant: string
  title: string
  settings: $Any
}
type Props = {
  showHelp: boolean
  addonsData: AddonData[]
  searchTreeData: $Any
  addonSchemas: $Any
  setShowHelp: (value: boolean) => void
  searchCallback: (searchText?: string, filterKeys?: { [key: string]: string[] }) => void
}

const SettingsListHeader = ({
  addonsData,
  searchTreeData,
  addonSchemas,
  showHelp,
  setShowHelp,
  searchCallback,
}: Props) => {
  if (addonsData.length === 0) {
    return null
  }

  const [search, setSearch] = useState<string>('')
  const [filterKeys, setFilterKeys] = useState<{ [key: string]: string[] }>({})
  useEffect(() => {
    filter()
  }, [addonsData, addonSchemas])

  useEffect(() => {
    searchCallback(search, filterKeys)
  }, [filterKeys])

  useEffect(() => {}, [filterKeys])

  const filter = (searchText = search) => {
    if (searchText === '') {
      setFilterKeys({})
      return []
    }

    // plain text search: characters such as ( or + are not regular expression syntax
    const regexp = RegExp(escapeRegExp(searchText), 'i')

    const newFilterKeys: { [key: string]: string[] } = {}
    for (const addon of addonsData) {
      // console.log('addon: ', addon)
      if (addonSchemas === undefined || addonSchemas[addon.name] === undefined) {
        continue
      }
      const hydratedObject = searchTreeData[addon.name] || {}
      const keyResults = sh.forValue(hydratedObject, regexp)

      const filterKeys = generateResultsAndFilterIds(keyResults)
      newFilterKeys[addon.name] = [...(newFilterKeys[addon.name] || []), ...filterKeys]
    }
    setFilterKeys(newFilterKeys)

    return []
  }

  return (
    <Toolbar>
      <SettingsSearchField>
        <Icon icon="search" className="search-icon" />
        <SearchDropdown
          placeholder="Search and filter settings"
          suggestions={[]}
          suggestionsLimit={10}
          isLoading={false}
          hideSuggestions={true}
          onSubmit={() => {
            searchCallback(search, filterKeys)
          }}
          onClear={() => searchCallback()}
          onFocus={() => {}}
          onClose={() => {}}
          filter={(newSearch) => {
            setSearch(newSearch)
            return filter(newSearch)
          }}
        />
      </SettingsSearchField>

      <Spacer />

      <Button
        onClick={() => {
          setShowHelp(!showHelp)
        }}
        icon="help"
        data-tooltip="Show help descriptions"
        selected={showHelp}
      />
    </Toolbar>
  )
}

export default SettingsListHeader
