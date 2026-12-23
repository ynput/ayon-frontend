import ayonClient from '@/ayon'
import { useEffect } from 'react'
import { Section, TablePanel } from '@ynput/ayon-react-components'
import { useLocalStorage } from '@shared/hooks'
import { EmptyPlaceholder } from '@shared/components'
import { RecordsTable } from '@shared/containers'

const COLUMNS = [
  { id: 'id', header: 'Site ID', accessorKey: 'id', size: 150, meta: { listTableGrow: true } },
  { id: 'platform', header: 'Platform', accessorKey: 'platform', size: 110 },
]

const SiteList = ({ value, onChange, style, multiselect = false }) => {
  const [preferredSite, setPreferredSite] = useLocalStorage('prefferedSite', null)
  const selection = (multiselect ? value : value && [value]) || []

  const onSelectionChange = (siteIds) => {
    onChange(multiselect ? siteIds : siteIds[0])
    setPreferredSite(siteIds[0])
  }

  useEffect(() => {
    if (
      !(multiselect ? value?.length : value) &&
      preferredSite &&
      ayonClient.settings.sites.find((site) => site.id === preferredSite)
    )
      onChange(multiselect ? [preferredSite] : preferredSite)
  }, [preferredSite])

  return (
    <Section style={style}>
      <TablePanel>
        {ayonClient.settings.sites.length ? (
          <RecordsTable
            ariaLabel="Sites"
            data={ayonClient.settings.sites}
            columns={COLUMNS}
            getRowId={(site) => site.id}
            multiSelection={multiselect}
            selectedRows={selection}
            onSelectedRowsChange={onSelectionChange}
          />
        ) : (
          <EmptyPlaceholder className="compact" icon="computer" message="No sites found" />
        )}
      </TablePanel>
    </Section>
  )
}

export default SiteList
