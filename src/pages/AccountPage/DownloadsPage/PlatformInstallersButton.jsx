// installers of one platform and version: a platform icon that downloads the installer,
// or opens a list of the variants (distributions, architectures) when there are more
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import { Icon } from '@ynput/ayon-react-components'
import * as Styled from './DownloadsPage.styled'
import PlatformVariantIcon from '@components/InstallerDownload/PlatformVariantIcon'
import InstallerVariantList from '@components/InstallerDownload/InstallerVariantList'
import {
  getInstallerVariantLabel,
  getManifestPlatformTag,
  getPlatformLabel,
} from '@helpers/platformTags'

const POPOVER_WIDTH = 320

const PlatformInstallersButton = ({ platform, version, installers = [], onDownload }) => {
  const buttonRef = useRef(null)
  const popoverRef = useRef(null)
  // fixed position of the open list, null when closed
  const [position, setPosition] = useState(null)
  const isOpen = !!position
  const platformLabel = getPlatformLabel(platform)
  const hasVariants = installers.length > 1

  // the list is rendered in a portal (the versions list scrolls and would clip it),
  // so it is closed when anything scrolls instead of following the button
  useEffect(() => {
    if (!isOpen) return
    const close = () => setPosition(null)
    const handleMouseDown = (e) => {
      if (popoverRef.current?.contains(e.target) || buttonRef.current?.contains(e.target)) return
      close()
    }
    const handleKey = (e) => e.key === 'Escape' && close()
    document.addEventListener('mousedown', handleMouseDown)
    document.addEventListener('keydown', handleKey)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('mousedown', handleMouseDown)
      document.removeEventListener('keydown', handleKey)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [isOpen])

  const handleClick = () => {
    if (!hasVariants) {
      onDownload(installers[0])
      return
    }
    if (isOpen) {
      setPosition(null)
      return
    }
    // below the button, aligned to its right edge, kept inside the window
    const rect = buttonRef.current.getBoundingClientRect()
    const left = Math.min(
      Math.max(8, rect.right - POPOVER_WIDTH),
      window.innerWidth - POPOVER_WIDTH - 8,
    )
    setPosition({ top: rect.bottom + 4, left })
  }

  const tooltip = hasVariants
    ? `${platformLabel}: ${installers.length} builds`
    : `${getInstallerVariantLabel(getManifestPlatformTag(installers[0]))}: ${
        installers[0].filename
      }`

  return (
    <>
      <Styled.PlatformButton
        ref={buttonRef}
        onClick={handleClick}
        className={clsx({ active: isOpen })}
        data-tooltip={isOpen ? undefined : tooltip}
        data-tooltip-delay={300}
        aria-label={tooltip}
        aria-expanded={hasVariants ? isOpen : undefined}
      >
        <PlatformVariantIcon platform={platform} />
        {hasVariants && <Icon icon={isOpen ? 'expand_less' : 'expand_more'} />}
      </Styled.PlatformButton>
      {isOpen &&
        createPortal(
          <Styled.VariantsPopover
            ref={popoverRef}
            style={{ top: position.top, left: position.left, width: POPOVER_WIDTH }}
          >
            <Styled.PopoverTitle>
              {platformLabel} launcher {version}
            </Styled.PopoverTitle>
            <InstallerVariantList
              installers={installers}
              onSelect={(installer) => {
                setPosition(null)
                onDownload(installer)
              }}
            />
          </Styled.VariantsPopover>,
          document.body,
        )}
    </>
  )
}

export default PlatformInstallersButton
