import { FC } from 'react'
import clsx from 'clsx'
import styled from 'styled-components'
import { theme } from '@ynput/ayon-react-components'
import { Menu, MenuContainer, MenuItemType, TableSearch } from '@shared/components'
import { Header, HeaderButton } from '@shared/containers/SimpleTable'
import { useMenuContext } from '@shared/context'

const MENU_ID = 'bundles-table-menu'

const HeaderStyled = styled(Header)`
  flex-direction: column;
`

const HeaderTop = styled(Header)`
  padding: 0;
  border: none;
`

const Title = styled.span`
  display: flex;
  align-items: center;
  ${theme.labelLarge}
  height: 32px;
  padding-left: 4px;
  white-space: nowrap;
  overflow: hidden;
  width: 100%;
`

const Buttons = styled.div`
  display: flex;
  gap: var(--base-gap-small);
`

interface BundlesTableHeaderProps {
  title: string
  // undefined = search closed, string = search open
  search: string | undefined
  onSearch: (search: string | undefined) => void
  menuItems: MenuItemType[]
}

const BundlesTableHeader: FC<BundlesTableHeaderProps> = ({
  title,
  search,
  onSearch,
  menuItems,
}) => {
  const { menuOpen, toggleMenuOpen } = useMenuContext()
  const isOpen = menuOpen === MENU_ID

  return (
    <HeaderStyled>
      <HeaderTop>
        <Title>{title}</Title>
        <Buttons>
          <HeaderButton
            icon="more_horiz"
            onClick={() => toggleMenuOpen(MENU_ID)}
            id={MENU_ID}
            className={clsx({ active: isOpen })}
          />
          <MenuContainer targetId={MENU_ID} id={MENU_ID} align="left">
            <Menu menu={menuItems} onClose={() => toggleMenuOpen(false)} />
          </MenuContainer>
          <HeaderButton
            icon="search"
            data-tooltip="Search bundles"
            onClick={() => typeof search !== 'string' && onSearch('')}
          />
        </Buttons>
      </HeaderTop>
      {typeof search === 'string' && (
        <TableSearch value={search} onChange={onSearch} onClose={() => onSearch(undefined)} />
      )}
    </HeaderStyled>
  )
}

export default BundlesTableHeader
