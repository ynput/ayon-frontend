import ayonClient from '@/ayon'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useLocalStorage } from '@shared/hooks'
import { TableListHeader } from '@shared/components/TableListHeader'
import SimpleTable, {
  Container,
  SimpleTableProvider,
  type SimpleTableRow,
} from '@shared/containers/SimpleTable'

type SiteListProps = { style?: CSSProperties } & (
  | { multiselect: true; value?: string[]; onChange: (siteIds: string[]) => void }
  | { multiselect?: false; value?: string | null; onChange: (siteId: string) => void }
)

const SiteList = ({ style, ...props }: SiteListProps) => {
  const [preferredSite, setPreferredSite] = useLocalStorage<string | null>('prefferedSite', null)
  const [search, setSearch] = useState<string>()
  const sites = ayonClient.settings.sites
  const tableData = useMemo(
    () =>
      (sites || []).map(
        ({ id, platform }): SimpleTableRow => ({
          id,
          name: id,
          label: id,
          badge: platform,
          subRows: [],
          data: { id },
        }),
      ),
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
    <SimpleTableProvider
      rowSelection={Object.fromEntries(selection.map((id) => [id, true]))}
      onRowSelectionChange={(rows) => onSelectionChange(Object.keys(rows))}
    >
      <Container style={style}>
        <TableListHeader
          title="Sites"
          searchLabel="Search sites"
          search={search}
          onSearch={setSearch}
        />
        <SimpleTable
          ariaLabel="Sites"
          data={tableData}
          isLoading={false}
          globalFilter={search}
          isMultiSelect={!!props.multiselect}
          enableClickToDeselect={false}
          emptyMessage="No sites found"
          emptyIcon="computer"
        />
      </Container>
    </SimpleTableProvider>
  )
}

export default SiteList
