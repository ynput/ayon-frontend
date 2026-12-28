import { useEffect, useMemo, useState } from 'react'
import { useListBundlesQuery, type Installer } from '@shared/api'
import coerce from 'semver/functions/coerce'
import compareBuild from 'semver/functions/compare-build'
import { useLocalStorage } from '@shared/hooks'
import { toast } from 'react-toastify'
import { useListInstallersQuery } from '@queries/installers/getInstallers'
import {
  comparePlatformTags,
  detectClientArch,
  detectClientPlatform,
  findClientInstaller,
  getManifestPlatformTag,
  type Arch,
} from '@helpers/platformTags'

// Function to group installers by a key (platform variants sorted by their tag)
const groupInstallersBy = (installers: Installer[], key: 'platform' | 'version') => {
  const groups = installers.reduce<Record<string, Installer[]>>((acc, installer) => {
    if (!acc[installer[key]]) {
      acc[installer[key]] = []
    }
    acc[installer[key]].push(installer)
    return acc
  }, {})
  for (const group of Object.values(groups)) {
    group.sort((a, b) => comparePlatformTags(getManifestPlatformTag(a), getManifestPlatformTag(b)))
  }
  return groups
}

type InstallerSources = NonNullable<Installer['sources']>

const useGetInstallerDownload = () => {
  const { data: { installers = [] } = {} } = useListInstallersQuery({})

  const { data: { bundles: bundleList = [] } = {} } = useListBundlesQuery({ archived: true })
  const production = useMemo(() => {
    return bundleList.find((bundle) => bundle.isProduction)
  }, [bundleList])

  const installerVersion = production?.installerVersion

  // Sort all installers by version using semver
  const sortedInstallers = useMemo(() => {
    return [...installers]
      .map((i) => ({ ...i, semver: coerce(i?.version) }))
      .sort((a, b) => {
        // If a doesn't have a valid version, sort it last
        if (!a.semver?.version) {
          return 1
        }
        // If b doesn't have a valid version, sort it last
        if (!b.semver?.version) {
          return -1
        }
        // If both have valid versions, compare them
        return (
          -1 * compareBuild(a.semver?.version, b.semver?.version) ||
          b.version.localeCompare(a.version)
        )
      })
  }, [installers])

  // Filter sorted installers into production installers
  const productionInstallers = useMemo(() => {
    return sortedInstallers.filter((installer) => installer.version === installerVersion)
  }, [sortedInstallers, installerVersion])

  // Use the function to group production and non-production installers
  const productionInstallersGroupedByPlatform = useMemo(
    () => groupInstallersBy(productionInstallers, 'platform'),
    [productionInstallers],
  )
  const allInstallersGroupedByPlatform = useMemo(
    () => groupInstallersBy(sortedInstallers, 'version'),
    [sortedInstallers],
  )

  // get operating system of user
  const userPlatform = useMemo(() => detectClientPlatform() || 'unknown', [])

  // CPU architecture of user, null when the browser does not tell (async, Chromium only)
  // undefined while it is being detected
  const [userArch, setUserArch] = useState<Arch | null | undefined>(undefined)
  useEffect(() => {
    let cancelled = false
    detectClientArch(detectClientPlatform()).then((arch) => {
      if (!cancelled) setUserArch(arch)
    })
    return () => {
      cancelled = true
    }
  }, [])

  // the production installer for the user's platform (and architecture when known)
  // null when there is none, or more variants that we can't choose from
  // (e.g. Linux distributions, macOS in a browser that does not tell the architecture)
  const userInstaller = useMemo(() => {
    if (userArch === undefined) return null
    return findClientInstaller(productionInstallers, { platform: userPlatform, arch: userArch })
  }, [productionInstallers, userPlatform, userArch])

  // there are production installers for the user's platform, but we can't pick one of them
  // the user has to choose on the downloads page
  const hasInstallerChoice = useMemo(
    () =>
      userArch !== undefined &&
      !userInstaller &&
      productionInstallers.some((installer) => installer.platform === userPlatform),
    [productionInstallers, userPlatform, userArch, userInstaller],
  )

  // in foundInstallerVersion, find the installer for the user's platform from sources
  const directDownload = useMemo(() => {
    const foundInstaller = userInstaller

    // If the found installer has no sources, return null
    if (!foundInstaller?.sources?.length) return null

    // Find the URL of the installer source that uses HTTP
    const foundInstallerUrl = foundInstaller.sources.find((source) => source.type === 'http')?.url

    // If an HTTP source URL is found, return an object with the URL and filename
    if (foundInstallerUrl) return { url: foundInstallerUrl, filename: foundInstaller.filename }

    // If no HTTP source URL is found, find the installer source that uses the server
    const foundInstallerFile = foundInstaller.sources.find((source) => source.type === 'server')

    // If a server source is found, build the download URL
    if (foundInstallerFile) {
      const url = `/api/desktop/installers/${foundInstaller.filename}`

      // If the URL is successfully built, return an object with the URL and filename
      if (url) return { url, filename: foundInstaller.filename }
    }

    // If no suitable source is found, return null
    return null
  }, [userInstaller])

  const [installersDownloaded, setInstallersDownloaded] = useLocalStorage<string[]>(
    'installers-downloaded',
    [],
  )

  const downloadFromUrl = (url: string, filename: string) => {
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', filename)
    document.body.appendChild(link)
    link.click()
    link.remove()
    // set localStorage
    setInstallersDownloaded([...installersDownloaded, filename])
  }

  const handleDownload = async (sources: InstallerSources, filename: string) => {
    // find a source of type === 'server
    const serverSource = sources.find((source) => source.type === 'server')
    const urlSource = sources.find((source) => source.type === 'http')
    const url = serverSource ? `/api/desktop/installers/${filename}` : urlSource?.url
    if (url) {
      // download the file
      downloadFromUrl(url, filename)
    } else {
      toast.error('URL for launcher not found')
    }
  }

  return {
    prodInstallers: productionInstallersGroupedByPlatform,
    allInstallers: allInstallersGroupedByPlatform,
    directDownload,
    userInstaller,
    hasInstallerChoice,
    installerVersion,
    platform: userPlatform,
    handleDownload,
  }
}

export default useGetInstallerDownload
