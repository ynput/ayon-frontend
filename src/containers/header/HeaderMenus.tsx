import type { FC } from 'react'
import { AppMenu, HelpMenu, UserMenu } from '@components/Menu'
import { MenuContainer } from '@shared/components'
import type { RootState } from '@state/store'

interface HeaderMenusProps {
  user: RootState['user']
  helpButton: HTMLElement | null
  appButton: HTMLElement | null
  userButton: HTMLElement | null
}

// the menus of the header's right hand buttons, each shown while it is the app's open menu
const HeaderMenus: FC<HeaderMenusProps> = ({ user, helpButton, appButton, userButton }) => (
  <>
    {!user.data.isGuest && (
      <>
        <MenuContainer id="help" target={helpButton} size="large">
          <HelpMenu user={user} />
        </MenuContainer>
        <MenuContainer id="app" target={appButton} size="large">
          <AppMenu user={user} />
        </MenuContainer>
      </>
    )}
    <MenuContainer id="user" target={userButton} size="large">
      <UserMenu user={user} />
    </MenuContainer>
  </>
)

export default HeaderMenus
