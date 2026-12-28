import ayonClient from '@/ayon'
import { useMemo, useEffect } from 'react'
import { Dropdown } from '@ynput/ayon-react-components'
import { useLocalStorage } from '@shared/hooks'

interface SiteDropdownProps {
  value: string | null
  onChange: (siteId: string | null) => void
  /** a button in the field sets no site */
  allowNull?: boolean
}

const SiteDropdown = ({ value, onChange, allowNull = false }: SiteDropdownProps) => {
  const [preferredSite, setPreferredSite] = useLocalStorage<string | null>('prefferedSite', null)

  const siteOptions = useMemo(
    () =>
      ((ayonClient.settings?.sites ?? []) as { id: string }[]).map((site) => ({
        value: site.id,
        label: site.id,
      })),
    [],
  )

  useEffect(() => {
    if (!value && preferredSite && siteOptions.find((site) => site.value === preferredSite))
      onChange(preferredSite)
  }, [preferredSite])

  const handleChange = ([siteId]: string[]) => {
    setPreferredSite(siteId)
    onChange(siteId)
  }

  return (
    <Dropdown
      value={value ? [value] : []}
      options={siteOptions}
      onChange={handleChange}
      onClearNull={allowNull ? () => onChange(null) : undefined}
      placeholder="Select a site"
      style={{ flexGrow: 1 }}
    />
  )
}

export default SiteDropdown
