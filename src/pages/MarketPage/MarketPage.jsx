import { Section } from '@ynput/ayon-react-components'
import { EmptyPlaceholder, EmptyPlaceholderFlexWrapper } from '@shared/components'
import MarketFilters from './MarketFilters'
import { getMarketFilter } from './MarketFiltersHelpers'
import { useEffect, useMemo, useState } from 'react'
import { StringParam, useQueryParam, withDefault } from 'use-query-params'
import DocumentTitle from '@components/DocumentTitle/DocumentTitle'

import {
  useMarketAddonListQuery,
  useMarketAddonDetailQuery,
  useGetMarketInstallEventsQuery,
  useLazyMarketAddonDetailQuery,
} from '@queries/market/getMarket'
import MarketAddonsList from './MarketAddonsList'
import AddonDetails from './MarketDetails/AddonDetails'
import { useListAddonsQuery } from '@shared/api'
import { mergeAddonWithDownloaded } from './mergeAddonsData'
import { throttle } from 'lodash'
import useDownload from './MarketDetails/useDownload'
import ConnectDialog from './ConnectDialog/ConnectDialog'
import { useRestart } from '@context'
import { toast } from 'react-toastify'
import { useGetReleasesQuery } from '@queries/releases/getReleases'
import { filterItems, transformReleasesToTable } from './helpers'
import ReleaseDetails from './MarketDetails/ReleaseDetails'
import { useAppDispatch } from '@state/store'
import { toggleReleaseInstaller } from '@state/releaseInstaller'
import { useGetYnputConnectionsQuery } from '@queries/ynputConnect'
import { usePowerpack } from '@shared/context'

const placeholders = [...Array(20)].map((_, i) => ({
  type: 'placeholder',
  group: undefined,
  items: [
    {
      name: `Addon ${i}`,
      isPlaceholder: true,
      subTitle: 'Loading...',
    },
  ],
}))

const MarketPage = () => {
  const dispatch = useAppDispatch()
  // GET ALL ADDONS IN MARKET
  const {
    data: marketAddonsData = [],
    isLoading: isLoadingAddons,
    error: errorAddons,
  } = useMarketAddonListQuery()
  // GET ALL INSTALLED ADDONS for addon details
  const { data: { addons: downloadedAddons } = {}, isLoading: isLoadingDownloaded } =
    useListAddonsQuery({})

  const { data: connectData } = useGetYnputConnectionsQuery({})

  // keep track of which addons are being downloaded
  const [downloadingAddons, setDownloadingAddons] = useState([])
  const [finishedDownloading, setFinishedDownloading] = useState([])
  const [failedDownloading, setFailedDownloading] = useState([])
  // updating is the same as downloading really, false, true, 'finished'
  const [isUpdatingAll, setIsUpdatingAll] = useState(false)
  const [isUpdatingAllFinished, setIsUpdatingAllFinished] = useState(false)

  const { powerLicense } = usePowerpack()

  const [isCloudConnected, setIsCloudConnected] = useState(false)
  // if the user hasn't connected to ynput cloud yet
  const [showConnectDialog, setShowConnectDialog] = useState(false)

  // FILTER ADDONS BY FIELDS
  const [filterType, setFilterType] = useQueryParam('type', withDefault(StringParam, 'addons'))
  const [selectedFilter, setSelectedFilter] = useQueryParam(
    'filter',
    withDefault(StringParam, 'all'),
  )
  const filter = useMemo(
    () => getMarketFilter(filterType, selectedFilter),
    [selectedFilter, filterType, getMarketFilter],
  )

  // subscribe to download events
  const { data: downloadProgress = [] } = useGetMarketInstallEventsQuery({})

  // QUERY PARAMS STATE
  const [selectedItemId, setSelectedItemId] = useQueryParam(
    'selected',
    withDefault(StringParam, null),
  )

  // keep track of download events and update downloading addons
  // this is used to show loading and done states on addons
  useEffect(() => {
    if (!downloadProgress.length) return

    // check for any addons that are still downloading
    const downloading = downloadProgress
      .filter((e) => e.status === 'in_progress')
      .map((e) => e?.summary?.name)
    const finished = downloadProgress
      .filter((e) => e.status === 'finished')
      .map((e) => e?.summary?.name)

    const failedEvents = downloadProgress.filter((e) => e.status === 'failed' && e?.summary?.name)
    const failedMessages = failedEvents.map((e) => ({
      name: e.summary?.name,
      error: e?.description.replace('Failed to process event: ', ''),
    }))
    const failedAddons = failedEvents.map((e) => e?.summary?.name)

    setDownloadingAddons((currentDownloadingAddons) => {
      const newDownloading = [...new Set([...currentDownloadingAddons, ...downloading])]
        .filter((addon) => !finished.includes(addon))
        .filter((addon) => !failedAddons.includes(addon))
        .filter((a) => a)
      return newDownloading
    })

    setFinishedDownloading((f) => [...new Set([...f, ...finished])])

    setFailedDownloading((f) => {
      // check if for duplicates
      const newFailed = failedMessages.filter((e) => !f.some((addon) => addon.name === e.name))
      return [...f, ...newFailed]
    })
  }, [downloadProgress, setDownloadingAddons, setFinishedDownloading])

  const { restartRequired } = useRestart()
  // callback when restart is requested
  const handleRestarted = () => {
    // reset downloading addons
    setDownloadingAddons([])
    setFinishedDownloading([])
    setIsUpdatingAll(false)
    setIsUpdatingAllFinished(false)
  }
  // once finished downloading has length, show restart banner
  useEffect(() => {
    if ((finishedDownloading.length || failedDownloading.length) && !downloadingAddons.length) {
      // all addons have finished downloading
      setIsUpdatingAll(false)
      // show all updated complete if none failed
      if (isUpdatingAll && !failedDownloading.length) setIsUpdatingAllFinished(true)

      if (finishedDownloading.length) {
        restartRequired({ callback: () => handleRestarted })
      }
    }
  }, [finishedDownloading, downloadingAddons])

  // GET SELECTED ADDON
  const { data: selectedAddonData = {}, isFetching: isFetchingAddon } = useMarketAddonDetailQuery(
    { addonName: selectedItemId },
    {
      skip: !selectedItemId || filterType !== 'addons' || !connectData?.connected,
    },
  )

  let marketAddons = useMemo(() => {
    let addons = [...marketAddonsData]

    // filter out addons that are for cloud only (when not on the cloud)
    addons = addons?.filter(
      (addon) => !!connectData?.managed || !addon?.flags?.includes('cloud-only'),
    )

    // sort by isDownloaded, isOutdated, isOfficial, name
    addons?.sort(
      (a, b) =>
        b.isDownloaded - a.isDownloaded ||
        !!b.isOutdated - !!a.isOutdated ||
        b.isOfficial - a.isOfficial ||
        a.name.localeCompare(b.name),
    )

    // if there are filters, filter the addons
    if (filter.length) {
      addons = filterItems(addons, filter)
    }

    return addons
  }, [marketAddonsData, filter, connectData])

  // update addon if downloadingAddons or finishedDownloading changes
  marketAddons = useMemo(() => {
    if (
      !marketAddons.length ||
      (!downloadingAddons.length &&
        !finishedDownloading.length &&
        !failedDownloading.length &&
        !isUpdatingAll)
    ) {
      return marketAddons
    }
    return marketAddons.map((addon) => {
      const isWaiting = addon.isOutdated && addon.isDownloaded && isUpdatingAll
      const isDownloading = downloadingAddons.includes(addon.name)
      const isFinished = finishedDownloading.includes(addon.name)
      const error = failedDownloading.find((f) => f.name === addon.name)?.error
      return {
        ...addon,
        isDownloading,
        isFinished,
        isWaiting,
        isFailed: !!error,
        error,
      }
    })
  }, [marketAddons, downloadingAddons, finishedDownloading, failedDownloading, isUpdatingAll])

  // merge selected addon with found addon in marketAddons
  const selectedAddon = useMemo(() => {
    if (!selectedItemId || !marketAddons) return {}
    const found = marketAddons.find((addon) => addon.name === selectedItemId) || {}

    const merge =
      mergeAddonWithDownloaded(
        {
          ...found,
          ...selectedAddonData,
        },
        downloadedAddons,
      ) || []

    return merge
  }, [selectedItemId, selectedAddonData, marketAddons, downloadedAddons])

  // GET BUNDLE RELEASES
  const {
    data: { releases: releasesData = [] } = {},
    isLoading: isLoadingReleases,
    error: errorReleases,
  } = useGetReleasesQuery({ all: true }, { skip: filterType !== 'releases' })

  // transform releases into a table list
  const releaseItems = useMemo(
    () => transformReleasesToTable(releasesData, powerLicense, filter),
    [releasesData, powerLicense, filter],
  )

  // merge selected release with found release in releasesData
  const selectedRelease = useMemo(() => {
    if (!selectedItemId || !releasesData) return {}
    const found = releasesData.find((release) => release.name === selectedItemId) || {}

    return {
      ...found,
      isActive: found.isLatest || powerLicense,
    }
  }, [releasesData, selectedItemId, powerLicense])

  // convert addons to grouping format
  const addonsGrouped = useMemo(() => {
    // convert to grouping format for list
    return marketAddons.map((addon) => ({
      type: 'addon',
      group: undefined,
      items: [{ ...addon, subTitle: addon.orgTitle }],
    }))
  }, [marketAddons])

  // SELECT TABLE ITEMS
  let tableItems

  if (filterType === 'releases') {
    if (isLoadingReleases) {
      tableItems = placeholders
    } else {
      tableItems = releaseItems
    }
  } else {
    if (isLoadingAddons) {
      tableItems = placeholders
    } else {
      tableItems = addonsGrouped
    }
  }

  // GET SELECTED ADDON LAZY for performance (fetches on addon hover)
  const [fetchAddonData] = useLazyMarketAddonDetailQuery()

  const [cachedIds, setCachedIds] = useState([])
  // prefetch addon
  const handleHover = throttle(async (id, type) => {
    if (!id) return
    if (type !== 'addon') return
    if (isLoadingAddons) return
    if (cachedIds.includes(id)) return
    setCachedIds([...cachedIds, id])
    await fetchAddonData({ addonName: id }, true)
  }, 1000)

  // once addons are loaded, prefetch the first 3 addons
  useEffect(() => {
    if (!marketAddons || isLoadingAddons) return
    const firstThree = marketAddons.slice(0, 3)
    firstThree.forEach((addon) => {
      if (!addon.name) return
      setCachedIds([...cachedIds, addon.name])
      fetchAddonData({ addonName: addon.name }, true)
    })
  }, [marketAddons, isLoadingAddons, setCachedIds])

  // pre-fetch next addon in the list when an addon is selected
  // only if it's not already cached and we aren't fetching already
  useEffect(() => {
    if (!selectedItemId || isLoadingAddons || isFetchingAddon) return
    const index = marketAddons.findIndex((addon) => addon.name === selectedItemId)
    for (let i = index + 1; i <= index + 3; i++) {
      const nextAddon = marketAddons[i]
      if (nextAddon && !cachedIds.includes(nextAddon.name)) {
        if (!nextAddon.name) return
        setCachedIds([...cachedIds, nextAddon.name])
        fetchAddonData({ addonName: nextAddon.name }, true)
      }
    }
  }, [selectedItemId, isLoadingAddons, isFetchingAddon, marketAddons, cachedIds, setCachedIds])

  const { downloadAddon } = useDownload((name) => setDownloadingAddons((a) => [...a, name]))

  // DOWNLOAD/UPDATE ADDON/RELEASE
  const handleAddonDownload = (name, version) => {
    if (isCloudConnected) {
      if (!version) return toast.error('No version found')
      return downloadAddon(name, version)
    } else {
      return setShowConnectDialog(true)
    }
  }

  const handleReleaseInstall = (name) => {
    // open menu
    dispatch(
      toggleReleaseInstaller({
        open: name,
        release: name,
        inherit: {
          addons: false,
          platforms: true,
        },
      }),
    )
  }

  const handleItemDownload = (type, name, version) => {
    switch (type) {
      case 'addon':
        handleAddonDownload(name, version)
        break
      case 'release':
        handleReleaseInstall(name)
        break
      default:
        break
    }
  }

  // only downloaded addons with a newer version can be updated
  const updatableAddons = useMemo(
    () => marketAddons.filter((addon) => addon.isOutdated && addon.isDownloaded),
    [marketAddons],
  )

  const handleUpdateAll = async () => {
    if (!updatableAddons.length) return
    setIsUpdatingAll(true)
    // for each outdated addon, download it
    const promises = updatableAddons.map((addon) =>
      handleAddonDownload(addon.name, addon.latestVersion),
    )

    const responses = await Promise.all(promises)

    const errors = responses.filter((r) => r?.error)
    const success = responses.filter((r) => r?.data)
    if (errors.length) {
      console.error(errors)
      toast.error('Error updating addons')
    }

    if (!success.length) {
      setIsUpdatingAll(false)
      setIsUpdatingAllFinished(true)
    }
  }

  const handleSelectFilter = (type, filterId) => {
    setSelectedItemId(null)
    setFilterType(type)
    setSelectedFilter(filterId)
  }

  const handleYnputConnect = (isConnected, hasSubs) => {
    if (isConnected) {
      setIsCloudConnected(true)
    }
  }

  return (
    <>
      <DocumentTitle title="Market • AYON" />
      <ConnectDialog
        visible={showConnectDialog}
        onHide={() => setShowConnectDialog(false)}
        redirect={`/market?addon=${selectedItemId}`}
      />
      <main style={{ flexDirection: 'column' }}>
        <Section style={{ overflow: 'hidden', flexDirection: 'row', justifyContent: 'center' }}>
          <MarketFilters
            filterType={filterType}
            onSelect={handleSelectFilter}
            selected={selectedFilter}
            onConnection={handleYnputConnect}
          />

          <MarketAddonsList
            items={tableItems}
            selected={selectedItemId}
            filter={filterType + selectedFilter}
            onSelect={setSelectedItemId}
            onHover={handleHover}
            onDownload={handleItemDownload}
            isLoading={isLoadingAddons}
            error={errorAddons || errorReleases}
            onUpdateAll={handleUpdateAll}
            hasUpdates={updatableAddons.length > 0}
            isUpdatingAll={isUpdatingAll}
            isUpdatingAllFinished={isUpdatingAllFinished}
          />

          {selectedItemId && filterType === 'releases' && (
            <ReleaseDetails
              release={selectedRelease}
              isLoading={isLoadingReleases}
              onDownload={handleReleaseInstall}
            />
          )}
          {selectedItemId && filterType === 'addons' && (
            <AddonDetails
              addon={selectedAddon}
              isLoading={isLoadingDownloaded || isFetchingAddon}
              setDownloadingAddons={setDownloadingAddons}
              onDownload={handleAddonDownload}
              isUpdatingAll={isUpdatingAll}
            />
          )}
          {!selectedItemId && (
            <EmptyPlaceholderFlexWrapper style={{ flex: 1, maxWidth: 800, minWidth: 250 }}>
              <EmptyPlaceholder icon="extension" message="Select an addon to see its details" />
            </EmptyPlaceholderFlexWrapper>
          )}
        </Section>
      </main>
    </>
  )
}

export default MarketPage
