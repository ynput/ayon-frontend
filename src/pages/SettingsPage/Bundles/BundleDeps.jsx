import { BorderedSection, Dialog, Icon } from '@ynput/ayon-react-components'
import React, { useMemo, useState } from 'react'
import BundleDepPackage from './BundleDepPackage'
import { useUpdateBundleMutation } from '@shared/api'
import { toast } from 'react-toastify'
import { getRequestErrorString } from '@shared/util'
import { useListDependencyPackagesQuery } from '@queries/dependencyPackages/getDependencyPackages'
import { useListInstallersQuery } from '@queries/installers/getInstallers'
import BundleDepsPicker from './BundleDepsPicker'
import { isGenericPlatformTag } from '@helpers/platformTags'
import PlatformVariantIcon from '@components/InstallerDownload/PlatformVariantIcon'
import { getBundleDepGroups } from '@helpers/bundleDepGroups'
import * as Styled from './BundleDeps.styled'

const BundleDeps = ({ bundle, onChange }) => {
  const initPackageForm = {
    platform: null,
    label: '',
    file: null,
  }
  const [updatePackageForm, setUpdatePackageForm] = useState(initPackageForm)

  // get dep packages from server
  const { data: { packages = [] } = {} } = useListDependencyPackagesQuery()
  // same args as the bundles page, so the cached list is used
  const { data: { installers = [] } = {} } = useListInstallersQuery({})

  const [updateBundle, { isLoading: isUpdating }] = useUpdateBundleMutation()

  const handleCloseForm = () => {
    setUpdatePackageForm(initPackageForm)
  }

  // platform is a platform tag (windows, linux-rocky9-x86_64, ...)
  // packageName null clears a generic platform and removes a variant
  const setBundleDepPackage = async (platform, packageName) => {
    const newDeps = { ...bundle.dependencyPackages }
    if (packageName || isGenericPlatformTag(platform)) {
      newDeps[platform] = packageName || null
    } else {
      // the server replaces the whole mapping, so a removed key is dropped
      delete newDeps[platform]
    }

    if (onChange) {
      onChange(newDeps)
      handleCloseForm()
      return
    }

    // update bundle
    const patch = {
      ...bundle,
      dependencyPackages: newDeps,
    }

    // update bundle on server
    try {
      await updateBundle({ bundleName: bundle.name, bundlePatchModel: patch, patch }).unwrap()
      handleCloseForm()
      toast.success('Bundle Dependency Package updated')
    } catch (error) {
      toast.error(`Bundle Dependency Package not updated: ${getRequestErrorString(error)}`)
    }
  }

  const installerVersion = bundle?.installerVersion

  const dependencyPackages = useMemo(
    () => bundle?.dependencyPackages || {},
    [bundle?.dependencyPackages],
  )

  // a line for each platform, with a row for each launcher variant when there are more of them
  const groups = useMemo(
    () => getBundleDepGroups({ installers, installerVersion, dependencyPackages, packages }),
    [installers, installerVersion, dependencyPackages, packages],
  )
  const hasInstallers = installers.some(
    (installer) => installerVersion && installer.version === installerVersion,
  )

  const [openPlatforms, setOpenPlatforms] = useState([])
  const togglePlatform = (platform) =>
    setOpenPlatforms((open) =>
      open.includes(platform) ? open.filter((p) => p !== platform) : [...open, platform],
    )

  const editPackage = (tag, label) =>
    setUpdatePackageForm({ platform: tag, label, file: dependencyPackages[tag] || null })

  return (
    <>
      <Dialog
        header={'Update dependency package'}
        isOpen={!!updatePackageForm.platform}
        onClose={handleCloseForm}
        size="sm"
        style={{ width: '500px' }}
      >
        <BundleDepsPicker
          packages={packages}
          value={updatePackageForm}
          initPackage={bundle?.dependencyPackages?.[updatePackageForm?.platform] || null}
          onChange={(v) => setUpdatePackageForm({ ...updatePackageForm, file: v[0] || null })}
          isUpdating={isUpdating}
          onSubmit={() => setBundleDepPackage(updatePackageForm?.platform, updatePackageForm?.file)}
          onRemove={() => setBundleDepPackage(updatePackageForm?.platform, null)}
          onCancel={handleCloseForm}
        />
      </Dialog>
      <BorderedSection title="Dependency packages" autoHeight showHeader withPadding>
        {bundle && (
          <Styled.List>
            {!hasInstallers && (
              <Styled.Message>
                {installerVersion
                  ? `No installers of launcher ${installerVersion} found.`
                  : 'Select a launcher version to set its dependency packages.'}
              </Styled.Message>
            )}
            {groups.map(({ platform, label, summary, rows, single }) => {
              if (single) {
                return (
                  <BundleDepPackage
                    key={platform}
                    row={single}
                    platform={platform}
                    platformLabel={label}
                    onEdit={() => editPackage(single.tag, label)}
                  />
                )
              }
              const isOpen = openPlatforms.includes(platform)
              return (
                <React.Fragment key={platform}>
                  <Styled.GroupHeader
                    onClick={() => togglePlatform(platform)}
                    aria-expanded={isOpen}
                  >
                    <Icon icon={isOpen ? 'expand_more' : 'chevron_right'} className="chevron" />
                    <span className="platform-icon">
                      <PlatformVariantIcon platform={platform} />
                    </span>
                    <span className="label">{label}</span>
                    <span className="value">{summary}</span>
                  </Styled.GroupHeader>
                  {isOpen &&
                    rows.map((row) => (
                      <BundleDepPackage
                        key={row.tag}
                        row={row}
                        onEdit={() => editPackage(row.tag, row.label)}
                      />
                    ))}
                </React.Fragment>
              )
            })}
          </Styled.List>
        )}
      </BorderedSection>
    </>
  )
}

export default BundleDeps
