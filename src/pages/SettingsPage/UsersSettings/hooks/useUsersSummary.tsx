import { useMemo } from 'react'
import type { FC } from 'react'
import { Link } from 'react-router-dom'
import styled from 'styled-components'
import { Button, Icon } from '@ynput/ayon-react-components'
import {
  CHECKS,
  COUNTS,
  ENUM,
  getAttributeAggregations,
  isSummaryActive,
  useGetUserPoolsQuery,
  useGetUserStatsQuery,
  useListAddonsQuery,
} from '@shared/api'
import type { AddonListItem, AttributeModel, MetricTarget, UsersPageArgs } from '@shared/api'
import type { RecordsTableProps, RecordsTableState } from '@shared/containers'
import type { SummaryCellContentProps } from '@shared/containers/ProjectTreeTable/types'
import type { SummaryCalc } from '@shared/containers/ProjectTreeTable/types/summaryTypes'
import { usePowerpack } from '@shared/context'
import { useAppSelector } from '@state/store'
import { useGetBundleAddon, useLoadModule } from '@shared/hooks'
import { getRequestErrorString, isVersionAtLeast } from '@shared/util'
import type { SettingsUser } from '../UsersSettings.types'
import {
  ACCESS_LEVELS,
  getAttributeColumnId,
  INVITATIONS,
  isAttributeColumn,
  type UserColumnId,
} from '../usersColumns'
import type { useUsersViewState } from './useUsersViewState'

const SummaryCellFallback: FC<SummaryCellContentProps> = () => null

// the first Power Pack version that knows the columns of the users table
const POWERPACK_VERSION = '1.10.2'

// a quiet offer: only the bolt has the color of the power features
const PowerFeatureButton = styled(Button)`
  padding: 2px 4px;
  color: var(--md-sys-color-on-surface-variant);

  .icon {
    color: var(--md-sys-color-tertiary);
  }
`

// the newest version on the server that has the summaries, whether a bundle uses it or not
const getInstalledUpdate = (addons: AddonListItem[] = []) => {
  const { versions = {} } = addons.find(({ name }) => name === 'powerpack') ?? {}
  return Object.keys(versions)
    .filter(
      (version) =>
        !versions[version].isBroken &&
        // as useLoadModule: the -dev build of the version will do
        (version === `${POWERPACK_VERSION}-dev` || isVersionAtLeast(version, POWERPACK_VERSION)),
    )
    .reduce<string | undefined>(
      (newest, version) => (newest && isVersionAtLeast(newest, version) ? newest : version),
      undefined,
    )
}

const LABELS = { primary: 'users' }

// shown until someone picks another one; the other columns start without a summary
const DEFAULT_SUMMARIES: Record<string, SummaryCalc> = {
  active: 'checked',
  accessLevel: 'values',
}

// what the server calculates for a column; the licenses come from the license pools
const COLUMN_TARGETS: Partial<Record<UserColumnId, MetricTarget>> = {
  fullName: { field: 'attrib.fullName', aggregations: COUNTS },
  email: { field: 'attrib.email', aggregations: COUNTS },
  accessLevel: { field: 'access_level', aggregations: ENUM },
  defaultAccessGroups: { field: 'default_access_groups', aggregations: ENUM },
  hasPassword: { field: 'has_password', aggregations: CHECKS },
  active: { field: 'active', aggregations: CHECKS },
  invitation: { field: 'invitation', aggregations: ENUM },
}

const COLORS: Record<string, string> = {
  admin: 'var(--md-sys-color-warning)',
  manager: 'var(--md-sys-color-primary)',
  user: 'var(--md-sys-color-outline)',
  service: 'var(--md-sys-color-outline-variant)',
  // as the icons in the cells
  none: 'var(--md-sys-color-outline)',
  pending: 'var(--md-sys-color-primary)',
  accepted: 'var(--md-sys-color-tertiary)',
  expired: 'var(--md-sys-color-warning)',
}

const toOptions = (values: { id: string; label: string }[]) =>
  values.map(({ id, label }) => ({ value: id, label, color: COLORS[id] }))

const COLUMN_OPTIONS: Partial<Record<string, SummaryCellContentProps['options']>> = {
  accessLevel: toOptions(ACCESS_LEVELS),
  invitation: toOptions(INVITATIONS),
}

const getTargets = (
  attributes: AttributeModel[],
  calcs: Record<string, SummaryCalc>,
  visibility: RecordsTableState['visibility'] = {},
): MetricTarget[] => {
  const isShown = (id: string) => isSummaryActive(id, calcs) && visibility[id] !== false
  // the number of users
  const targets: MetricTarget[] = [{ field: 'name', aggregations: COUNTS }]
  for (const [id, target] of Object.entries(COLUMN_TARGETS)) {
    if (isShown(id)) targets.push(target)
  }
  for (const { name, data } of attributes) {
    if (!isShown(getAttributeColumnId(name))) continue
    const aggregations =
      data.type === 'boolean'
        ? CHECKS
        : getAttributeAggregations({ type: data.type, enum: data.enum ?? undefined })
    if (aggregations) targets.push({ field: `attrib.${name}`, aggregations })
  }
  return targets
}

interface UsersSummaryProps
  extends Pick<ReturnType<typeof useUsersViewState>, 'tableState' | 'summaries' | 'setSummary'> {
  usersArgs: UsersPageArgs
  attributes: AttributeModel[]
  selectedCount: number
  skip: boolean
}

/** The footer with a summary of each column, a power feature: without a license it offers that. */
export const useUsersSummary = ({
  usersArgs: { filter, search },
  attributes,
  tableState: { visibility },
  summaries,
  setSummary,
  selectedCount,
  skip,
}: UsersSummaryProps): RecordsTableProps<SettingsUser>['footer'] => {
  const { powerLicense, isLoading: isCheckingLicense, setPowerpackDialog } = usePowerpack()
  // the server only shows the market and the bundles to admins
  const isAdmin = useAppSelector((state) => state.user.data.isAdmin)
  const [SummaryCell, { isLoaded, isLoading, outdated }] = useLoadModule<
    FC<SummaryCellContentProps>
  >({
    addon: 'powerpack',
    remote: 'views',
    module: 'SummaryCellContent',
    fallback: SummaryCellFallback,
    minVersion: POWERPACK_VERSION,
    skip: !powerLicense,
  })
  const { bundleVariant } = useGetBundleAddon()
  const { data: addonList, isLoading: isLoadingAddons } = useListAddonsQuery(
    {},
    { skip: !outdated },
  )
  const isEnabled = powerLicense && (isLoaded || isLoading)

  const calcs = useMemo(() => ({ ...DEFAULT_SUMMARIES, ...summaries.calc }), [summaries.calc])
  const targets = useMemo(
    () => getTargets(attributes, calcs, visibility),
    [attributes, calcs, visibility],
  )
  const {
    data: stats,
    currentData,
    isFetching,
    error,
  } = useGetUserStatsQuery({ filter, search, targets }, { skip: !isEnabled || skip })

  const { data: userPools } = useGetUserPoolsQuery(undefined, { skip: !isEnabled })

  const fieldStats = useMemo(
    () =>
      stats?.map((stat) =>
        // these two attributes have a column of their own
        ['attrib_fullName', 'attrib_email'].includes(stat.columnName)
          ? { ...stat, columnName: stat.columnName.replace('attrib_', '') }
          : stat,
      ),
    [stats],
  )

  if (!powerLicense) {
    if (isCheckingLicense) return undefined
    return {
      message: (
        <PowerFeatureButton
          variant="text"
          icon="bolt"
          iconProps={{ filled: true }}
          onClick={() => setPowerpackDialog('columnSummaries')}
        >
          Get total users, active users and more statistics with Power Pack
        </PowerFeatureButton>
      ),
    }
  }
  if (outdated) {
    if (isLoadingAddons) return undefined
    const update = getInstalledUpdate(addonList?.addons)
    const purpose = 'to see total users and other statistics'
    const marketLink = { to: '/market?selected=powerpack', label: 'Open in Market' }
    const bundleLink = {
      // production: a copy of the production bundle with the new version, as from the market
      to:
        bundleVariant === 'production'
          ? `/settings/bundles?duplicate=prod&addon=powerpack&versions=${encodeURIComponent(
              JSON.stringify({ powerpack: update }),
            )}`
          : '/settings/bundles',
      label: 'Update bundle',
    }
    const link = update ? bundleLink : marketLink
    return {
      message: (
        <>
          <Icon icon="info" />
          {update
            ? `Power Pack ${update} is installed. Update the ${bundleVariant} bundle to use it ${purpose} (in use: ${outdated.current})`
            : `Update Power Pack to ${outdated.required} or newer ${purpose} (installed: ${outdated.current})`}
          {isAdmin && (
            <Link to={link.to}>
              <Button variant="tertiary" style={{ padding: '2px 8px' }}>
                {link.label} <Icon icon="arrow_right_alt" />
              </Button>
            </Link>
          )}
        </>
      ),
    }
  }
  if (!isEnabled) return undefined

  return {
    isLoading: !isLoaded,
    statsLoading: isFetching && !currentData,
    error: error && getRequestErrorString(error),
    renderCellContent: (columnId) => (
      <SummaryCell
        columnId={columnId}
        attribs={attributes as SummaryCellContentProps['attribs']}
        fieldStats={fieldStats}
        calc={calcs[columnId]}
        onCalcChange={(calc) => setSummary('calc', columnId, calc)}
        // the table has one kind of rows
        onFormatChange={() => {}}
        onScopeChange={() => {}}
        hiddenItems={summaries.hidden[columnId]}
        onHiddenItemsChange={(hidden) => setSummary('hidden', columnId, hidden)}
        mainCountLabels={LABELS}
        selectedCount={selectedCount}
        options={isAttributeColumn(columnId) ? undefined : COLUMN_OPTIONS[columnId]}
        quotas={columnId === 'userPool' ? userPools : undefined}
      />
    ),
  }
}
