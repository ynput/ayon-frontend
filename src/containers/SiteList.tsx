import ayonClient from '@/ayon'
import { useEffect, useMemo, type CSSProperties } from 'react'
import { useLocalStorage } from '@shared/hooks'
import SearchableList from './SearchableList'

type SiteListProps = { style?: CSSProperties } & (
  | { multiselect: true; value?: string[]; onChange: (siteIds: string[]) => void }
  | { multiselect?: false; value?: string | null; onChange: (siteId: string) => void }
)

const SiteList = ({ style, ...props }: SiteListProps) => {
  const [preferredSite, setPreferredSite] = useLocalStorage<string | null>('prefferedSite', null)
  const sites = ayonClient.settings.sites
  const rows = useMemo(
    () => (sites || []).map(({ id, platform }) => ({ id, label: id, badge: platform })),
    [sites],
  )
  const selection = (props.multiselect ? props.value : props.value && [props.value]) || []

  const select = (siteIds: string[]) =>
    props.multiselect ? props.onChange(siteIds) : props.onChange(siteIds[0])

  const onSelectionChange = (siteIds: string[]) => {
    select(siteIds)
    setPreferredSite(siteIds[0])
  }

  useEffect(() => {
    if (!selection.length && preferredSite && sites?.find((site) => site.id === preferredSite))
      select([preferredSite])
  }, [preferredSite])

  return (
    <SearchableList
      title="Sites"
      searchLabel="Search sites"
      rows={rows}
      selection={selection}
      onSelectionChange={onSelectionChange}
      isMultiSelect={!!props.multiselect}
      enableClickToDeselect={false}
      emptyMessage="No sites found"
      emptyIcon="computer"
      style={style}
    />
  )
}

export default SiteList
