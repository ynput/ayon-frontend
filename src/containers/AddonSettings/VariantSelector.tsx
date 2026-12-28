import { Button } from '@ynput/ayon-react-components'
import { useAppSelector } from '@state/store'
import styled from 'styled-components'
import { useListBundlesQuery } from '@shared/api'
import { toast } from 'react-toastify'

// The labels shorten when the addon list (the `addon-list` container) is narrow:
// Production, Staging, Dev, then Prod, Stage, Dev, then P, S, D. The widths fit the studio
// settings' toolbar; `$extraWidth` is what the toolbar's other buttons take beyond it.
const ButtonContainer = styled.div<{ $extraWidth: number }>`
  display: flex;
  flex-direction: row;
  gap: var(--base-gap-small);

  .short,
  .letter {
    display: none;
  }

  @container addon-list (max-width: ${({ $extraWidth }) => 310 + $extraWidth}px) {
    .full {
      display: none;
    }
    .short {
      display: inline;
    }
  }

  @container addon-list (max-width: ${({ $extraWidth }) => 250 + $extraWidth}px) {
    .short {
      display: none;
    }
    .letter {
      display: inline;
    }
  }
`

const LABELS = {
  production: ['Production', 'Prod', 'P'],
  staging: ['Staging', 'Stage', 'S'],
  dev: ['Dev', 'Dev', 'D'],
} as const

const VARIANT_STYLES = {
  production: {
    backgroundColor: 'var(--color-hl-production)',
    color: 'var(--color-on-hl-production)',
  },
  staging: {
    backgroundColor: 'var(--color-hl-staging)',
    color: 'var(--color-on-hl-staging)',
  },
  dev: {
    backgroundColor: 'var(--color-hl-developer)',
    color: 'var(--color-on-hl)',
  },
} as const

interface VariantSelectorProps {
  variant: string
  setVariant: (variant: string) => void
  disabled?: boolean
  showDev?: boolean
  /** px the toolbar's other buttons take beyond the studio settings' ones, so labels shorten sooner */
  extraWidth?: number
}

const VariantSelector = ({
  variant,
  setVariant,
  showDev = false,
  disabled = false,
  extraWidth = 0,
}: VariantSelectorProps) => {
  const { data: { bundles = [] } = {} } = useListBundlesQuery({ archived: false })
  const isDeveloper = useAppSelector((state) => state.user.data.isDeveloper)
  const userName = useAppSelector((state) => state.user.name)

  const buttons =
    isDeveloper && showDev
      ? (['production', 'staging', 'dev'] as const)
      : (['production', 'staging'] as const)

  const handleOnChange = (variant: (typeof buttons)[number]) => {
    if (variant === 'dev') {
      // find dev bundle that belongs to the user
      const devBundle = bundles.find((bundle) => bundle.isDev && bundle.activeUser === userName)
      if (devBundle) {
        setVariant(devBundle.name)
      } else {
        toast.warn('No dev bundle found for your user. Please create one first.')
      }
    } else {
      setVariant(variant)
    }
  }

  return (
    <ButtonContainer $extraWidth={extraWidth}>
      {buttons.map((variantType) => (
        <Button
          key={variantType}
          aria-label={LABELS[variantType][0]}
          onClick={() => handleOnChange(variantType)}
          style={
            variantType === variant ||
            (variantType === 'dev' && !['production', 'staging'].includes(variant))
              ? VARIANT_STYLES[variantType]
              : {}
          }
          disabled={disabled}
        >
          <span className="full">{LABELS[variantType][0]}</span>
          <span className="short">{LABELS[variantType][1]}</span>
          <span className="letter">{LABELS[variantType][2]}</span>
        </Button>
      ))}
    </ButtonContainer>
  )
}

export default VariantSelector
