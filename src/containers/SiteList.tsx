import ayonClient from '@/ayon'
import { useEffect, type CSSProperties } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { Section, TablePanel } from '@ynput/ayon-react-components'
import { useLocalStorage } from '@shared/hooks'
import { EmptyPlaceholder } from '@shared/components'
import { RecordsTable } from '@shared/containers'
import type { SiteInfo } from '@shared/api'

type SiteListProps = { style?: CSSProperties } & (
  | { multiselect: true; value?: string[]; onChange: (siteIds: string[]) => void }
  | { multiselect?: false; value?: string | null; onChange: (siteId: string) => void }
)

const COLUMNS: ColumnDef<SiteInfo, any>[] = [
  { id: 'id', header: 'Site ID', accessorKey: 'id', size: 150, meta: { listTableGrow: true } },
  { id: 'platform', header: 'Platform', accessorKey: 'platform', size: 110 },
]

const SiteList = ({ style, ...props }: SiteListProps) => {
  const [preferredSite, setPreferredSite] = useLocalStorage<string | null>('prefferedSite', null)
  const sites = ayonClient.settings.sites || []
  const selection = (props.multiselect ? props.value : props.value && [props.value]) || []

  const select = (siteIds: string[]) =>
    props.multiselect ? props.onChange(siteIds) : props.onChange(siteIds[0])

  const onSelectionChange = (siteIds: string[]) => {
    select(siteIds)
    setPreferredSite(siteIds[0])
  }

  useEffect(() => {
    if (!selection.length && preferredSite && sites.find((site) => site.id === preferredSite))
      select([preferredSite])
  }, [preferredSite])

  return (
    <Section style={style}>
      <TablePanel>
        {sites.length ? (
          <RecordsTable
            ariaLabel="Sites"
            data={sites}
            columns={COLUMNS}
            getRowId={(site) => site.id}
            multiSelection={props.multiselect}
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
