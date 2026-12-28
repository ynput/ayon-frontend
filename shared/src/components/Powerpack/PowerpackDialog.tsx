import * as Styled from './PowerpackDialog.styled'
import { FC, ReactNode, useState } from 'react'
import { Icon } from '@ynput/ayon-react-components'
import { FreeTrialLink } from './FreeTrialLink'
import {
  powerpackFeatureOrder,
  powerpackFeatures,
  usePowerpack,
  type PowerpackDialogType,
} from '@shared/context'
import { CTAButton } from './CTAButton'

export interface PowerpackDialogProps {
  label?: string
  description?: string
  features?: Record<string, Pick<PowerpackDialogType, 'bullet' | 'icon'>>
  isCloseable?: boolean
  addon?: {
    name: string
    icon: string
  }
  // a line under the subscribe button
  note?: ReactNode
}

export const PowerpackDialog: FC<PowerpackDialogProps> = ({
  label,
  description,
  features,
  isCloseable = true,
  addon,
  note,
}) => {
  const [showAll, setShowAll] = useState(false)
  const { setPowerpackDialog, selectedPowerPack, powerpackDialog, addonDialog } = usePowerpack()

  // Determine if we're showing an addon dialog (from context or props)
  const isAddon = !!addon || !!addonDialog

  // Resolve the active dialog values: props override context, addon context provides its own data
  const activeLabel = label ?? powerpackDialog?.label ?? addonDialog?.label
  const activeDescription =
    description ??
    powerpackDialog?.description ??
    (addonDialog
      ? addonDialog.features[addonDialog.selectedFeature ?? '']?.description ??
        Object.values(addonDialog.features)[0]?.description
      : undefined)
  const activeIcon = addon?.icon ?? (addonDialog ? addonDialog.icon : 'bolt')

  if (!powerpackDialog && !addonDialog && (!label || !description)) return null

  // Resolve the features list and sort it
  const resolveFeatures = (): [string, Pick<PowerpackDialogType, 'bullet' | 'icon'>][] => {
    // Explicit features prop takes highest priority
    if (features) {
      return Object.entries(features)
    }

    // Addon dialog from context
    if (addonDialog) {
      const ordered = addonDialog.featureOrder
        .filter((key) => key in addonDialog.features)
        .map(
          (key) =>
            [key, addonDialog.features[key]] as [
              string,
              Pick<PowerpackDialogType, 'bullet' | 'icon'>,
            ],
        )

      // Move selected feature to top
      if (addonDialog.selectedFeature) {
        const idx = ordered.findIndex(([key]) => key === addonDialog.selectedFeature)
        if (idx > 0) {
          const [item] = ordered.splice(idx, 1)
          ordered.unshift(item)
        }
      }

      return ordered
    }

    // Default: powerpack features
    return Object.entries(powerpackFeatures).sort(([keyA], [keyB]) => {
      if (keyA === selectedPowerPack) return -1
      if (keyB === selectedPowerPack) return 1

      const indexA = powerpackFeatureOrder.indexOf(keyA as any)
      const indexB = powerpackFeatureOrder.indexOf(keyB as any)

      if (indexA > -1 && indexB > -1) {
        return indexA - indexB
      }
      if (indexA > -1) return -1
      if (indexB > -1) return 1
      return 0
    })
  }

  const sortedFeatures = resolveFeatures()

  const handleClose = () => {
    if (!isCloseable) return
    setPowerpackDialog(null)
    setShowAll(false)
  }

  return (
    <Styled.PowerpackDialog
      isOpen
      onClose={handleClose}
      size="lg"
      hideCancelButton={!isCloseable}
      hideBackdrop={!isCloseable}
    >
      <Styled.MainFeature>
        <h1>
          <Icon icon={activeIcon} />
          {activeLabel}
        </h1>
        <h2>{activeDescription}</h2>
      </Styled.MainFeature>

      <Styled.FeaturesList>
        {isAddon ? (
          <h3>
            Unlock all <span className="green">Premium Addons</span> with an AYON Studio
            subscription.
          </h3>
        ) : (
          <h3>
            Unlock all <Icon icon="bolt" /> <span className="green">Power Features</span> with an
            AYON subscription.
          </h3>
        )}
        <ul>
          {sortedFeatures.slice(0, showAll ? undefined : 5).map(([key, value]) => (
            <li key={key}>
              <Icon icon={value.icon ?? 'check'} />
              <span>{value.bullet}</span>
            </li>
          ))}
        </ul>
        {!showAll && sortedFeatures.length > 5 && (
          <Styled.ShowAll onClick={() => setShowAll(true)}>Show all</Styled.ShowAll>
        )}
      </Styled.FeaturesList>
      <FreeTrialLink addon={addon?.name}>
        <CTAButton />
      </FreeTrialLink>
      {note && <Styled.Note>{note}</Styled.Note>}
    </Styled.PowerpackDialog>
  )
}
