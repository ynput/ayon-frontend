import { useEffect, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import { useContributions } from '@ynput/ayon-addon'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { UserImage } from '@shared/components'

import Breadcrumbs from '../Breadcrumbs/Breadcrumbs'
import { HeaderButton } from '@shared/components'
import { lazyComponent } from '@shared/util'
import { useAfterStartup } from '@shared/hooks'
import { useAppSelector } from '@state/store'
import { useMenuContext } from '@shared/context'
import styled from 'styled-components'
import { useRestart } from '@context'
import clsx from 'clsx'
import InboxNotificationIcon from './InboxNotification'
import ChatBubbleButton from './ChatBubbleButton'

// the project menu (projects table) loads when it first opens
const ProjectMenu = lazyComponent(() => import('../ProjectMenu/projectMenu').then((m) => m.default))
// the help, app and user menus load soon after start up, or when one opens before that
const HeaderMenus = lazyComponent(() => import('./HeaderMenus').then((m) => m.default))
// only when an addon adds something to the header
const AddonHeaderItems = lazyComponent(() => import('./AddonHeaderItems').then((m) => m.default))
// not worth slowing down the page load for
const HeaderPrompts = lazyComponent(() => import('./HeaderPrompts').then((m) => m.default))
// only for users who can switch to a staging or dev bundle
const BundleModeSelector = lazyComponent(() =>
  import('./BundleMode/BundleMode').then((m) => m.default),
)

const FlexWrapper = styled.div`
  display: flex;
  gap: var(--base-gap-small);
`

const FlexWrapperEnd = styled.div`
  display: flex;
  gap: var(--base-gap-small);
  justify-content: end;
  align-items: center;
`

const ProjectsButton = styled(HeaderButton)`
  align-items: center;
  display: flex;
`

const UserButton = styled(HeaderButton)`
  padding: 6px;
`

const Header: React.FC = () => {
  const { menuOpen, toggleMenuOpen, setMenuOpen } = useMenuContext()

  // the project menu loads on its first open, then stays mounted so it keeps its expanded folders
  const [projectMenuLoaded, setProjectMenuLoaded] = useState(false)
  if (menuOpen === 'project' && !projectMenuLoaded) setProjectMenuLoaded(true)
  const isAfterStartup = useAfterStartup()
  useEffect(() => {
    if (isAfterStartup) HeaderMenus.preload().catch(() => {})
  }, [isAfterStartup])
  const handleToggleMenu = (menu: string | false) => toggleMenuOpen(menu)
  const handleSetMenu = (menu: string | false) => setMenuOpen(menu)
  const location = useLocation()
  const navigate = useNavigate()
  // get user from redux store
  const user = useAppSelector((state) => state.user)
  const hasAddonItems = useContributions('header.item').contributions.length > 0
  const showAddonItems = hasAddonItems && !user.data.isGuest
  const avatarKey = useAppSelector((state) => state.user.avatarKey)

  const { isDeveloper, isStagingEnabled }: { isDeveloper?: boolean; isStagingEnabled?: boolean } =
    user.data
  const canSwitchBundle = isDeveloper || isStagingEnabled

  // restart server notification
  const { isSnoozing } = useRestart()

  // BUTTON REFS used to attach menu to buttons
  const helpButtonRef = useRef<HTMLButtonElement>(null)
  const userButtonRef = useRef<HTMLButtonElement>(null)
  const appButtonRef = useRef<HTMLButtonElement>(null)

  // if last path in pathname is 'appMenu' then open appMenu
  useEffect(() => {
    if (location.pathname.split('/').pop() === 'appMenu') {
      // parse query params from current URL
      const searchParams = new URLSearchParams(location.search)

      // set localStorage to true
      localStorage.setItem('appMenuOpen', 'true')
      // then remove 'appMenu' from pathname
      const newPathname = location.pathname.replace('/appMenu', '')

      // append query params to new URL
      const newUrl = `${newPathname}${searchParams.toString() ? `?${searchParams.toString()}` : ''}`
      navigate(newUrl, { replace: true })
    } else if (localStorage.getItem('appMenuOpen') === 'true') {
      handleSetMenu('app')
      // delete
      localStorage.removeItem('appMenuOpen')
    }
  }, [location.pathname, localStorage])

  const handleNavClick = (e: MouseEvent<HTMLElement>) => {
    // if target us nav, then close menu
    if ((e.target as HTMLElement).tagName === 'NAV') handleSetMenu(false)
  }

  // if on certain page, hide
  const hiddenOnPages = ['/review']
  if (hiddenOnPages.includes(location.pathname)) return null

  return (
    <nav className="primary" onClick={handleNavClick}>
      <FlexWrapper>
        {user.uiExposureLevel >= 500 && (
          <ProjectsButton
            icon="left_panel_open"
            variant="nav"
            onClick={() => handleToggleMenu('project')}
          />
        )}

        <Link to={'/dashboard/tasks'}>
          <HeaderButton
            icon="home"
            label="Home"
            variant="nav"
            className={clsx({ selected: location.pathname.startsWith('/dashboard') })}
            id="home-button"
            iconProps={{ filled: true }}
          />
        </Link>

        {showAddonItems && <AddonHeaderItems placement="left" />}

        {projectMenuLoaded && (
          <ProjectMenu isOpen={menuOpen === 'project'} onHide={() => handleSetMenu(false)} />
        )}
      </FlexWrapper>

      <Breadcrumbs />
      <FlexWrapperEnd id="header-menu-right">
        {isAfterStartup && <HeaderPrompts isAdmin={user.data.isAdmin} />}
        {canSwitchBundle && <BundleModeSelector />}

        {!user.data.isGuest && (
          <>
            {hasAddonItems && <AddonHeaderItems placement="right" />}
            <ChatBubbleButton />

            <HeaderButton
              icon="help"
              ref={helpButtonRef}
              onClick={() => handleToggleMenu('help')}
              className={clsx({ active: menuOpen === 'help' })}
              variant="nav"
            />

            {/* Inbox icon */}
            <InboxNotificationIcon />

            <HeaderButton
              icon="apps"
              onClick={() => handleToggleMenu('app')}
              ref={appButtonRef}
              variant="nav"
              className={clsx({ active: menuOpen === 'app', notification: isSnoozing })}
            />
          </>
        )}

        <UserButton
          className={clsx({ active: menuOpen === 'user' })}
          onClick={() => handleToggleMenu('user')}
          aria-label="User menu"
          ref={userButtonRef}
          variant="nav"
        >
          <UserImage size={25} name={user?.name} imageKey={avatarKey} />
        </UserButton>
        {['help', 'app', 'user'].includes(String(menuOpen)) && (
          <HeaderMenus
            user={user}
            helpButton={helpButtonRef.current}
            appButton={appButtonRef.current}
            userButton={userButtonRef.current}
          />
        )}
      </FlexWrapperEnd>
    </nav>
  )
}

export default Header
