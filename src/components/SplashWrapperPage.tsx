import { FC, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import styled from 'styled-components'
import { PowerpackDialog, PowerpackDialogProps } from '@shared/components'
import { useGetCurrentUserQuery } from '@shared/api'
import AddonUnavailableDialog from './AddonUnavailableDialog'
import { useAddonSplashState } from './SplashWrapperPageHelpers'

const Container = styled.div`
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
  background-color: black;
  overflow: hidden;
`

const BGImage = styled.img`
  position: absolute;
  inset: 0;
  top: -4px;
  width: 100%;
  height: 100%;
  object-fit: cover;
  z-index: 1;

  /* blur */
  filter: blur(2px);
  opacity: 0.5;
`

interface SplashWrapperPageProps extends PowerpackDialogProps {
  splashImage?: string
  children?: ReactNode
}

export const SplashWrapperPage: FC<SplashWrapperPageProps> = ({
  splashImage = '/splash/review-splash.png',
  children,
  ...dialogProps
}) => {
  // the sales dialog only when the addon isn't installed or has no license: a licensed studio with
  // the addon missing from its bundle has nothing to buy
  const addonState = useAddonSplashState(dialogProps.addon?.name)
  const { data: currentUser } = useGetCurrentUserQuery()

  const renderDialog = () => {
    if (addonState.status === 'loading') return null
    if (addonState.status === 'notLicensed') {
      return <PowerpackDialog isCloseable={false} {...dialogProps} />
    }
    if (dialogProps.addon && addonState.status !== 'notInstalled') {
      return (
        <AddonUnavailableDialog
          label={dialogProps.label}
          addon={dialogProps.addon}
          state={addonState}
        />
      )
    }
    // only the addon's own code knows the license, and it isn't here to ask
    const note = dialogProps.addon && (
      <>
        Already subscribed?{' '}
        {currentUser?.data?.isAdmin ? (
          <>
            Install the addon from the{' '}
            <Link to={`/market?selected=${dialogProps.addon.name}`}>Market</Link>.
          </>
        ) : (
          'Ask your AYON administrator to install the addon.'
        )}
      </>
    )
    return <PowerpackDialog isCloseable={false} note={note} {...dialogProps} />
  }

  return (
    <Container>
      <BGImage src={splashImage} alt="Addon Splash" />
      {renderDialog()}
      {children}
    </Container>
  )
}

export default SplashWrapperPage
