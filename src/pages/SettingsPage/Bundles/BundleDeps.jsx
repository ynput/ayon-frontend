import { BorderedSection, FormLayout, Dialog } from '@ynput/ayon-react-components'
import React, { useMemo, useState } from 'react'
import BundleDepPackage from './BundleDepPackage'
import { useUpdateBundleMutation } from '@shared/api'
import { toast } from 'react-toastify'
import { getRequestErrorString } from '@shared/util'
import { useListDependencyPackagesQuery } from '@queries/dependencyPackages/getDependencyPackages'
import { useListInstallersQuery } from '@queries/installers/getInstallers'
import BundleDepsPicker from './BundleDepsPicker'
import {
  getManifestPlatformTag,
  isGenericPlatformTag,
  sortPlatformTags,
} from '@helpers/platformTags'
import styled from 'styled-components'

const Message = styled.span`
  color: var(--md-sys-color-outline);
`

const BundleDeps = ({ bundle, onChange }) => {
  const initPackageForm = {
    platform: null,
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

  // a row for each platform variant (platform, distribution, architecture) the bundle's
  // launcher version has an installer for; the launcher looks up exactly that tag first
  const launcherTags = useMemo(
    () =>
      sortPlatformTags(
        installers
          .filter((installer) => installerVersion && installer.version === installerVersion)
          .map((installer) => getManifestPlatformTag(installer)),
      ),
    [installers, installerVersion],
  )

  // packages already set for tags without a launcher stay visible, so they can be removed
  const platforms = useMemo(() => {
    const setTags = Object.entries(bundle?.dependencyPackages || {})
      .filter(([tag, packageName]) => packageName && !launcherTags.includes(tag))
      .map(([tag]) => tag)
    return sortPlatformTags([...launcherTags, ...setTags]).map((tag) => ({
      id: tag,
      hasLauncher: launcherTags.includes(tag),
    }))
  }, [launcherTags, bundle?.dependencyPackages])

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
          onCancel={handleCloseForm}
        />
      </Dialog>
      <BorderedSection title="Dependency packages" autoHeight showHeader withPadding>
        {bundle && (
          <FormLayout>
            {!launcherTags.length && (
              <Message>
                {installerVersion
                  ? `No installers of launcher ${installerVersion} found.`
                  : 'Select a launcher version to set its dependency packages.'}
              </Message>
            )}
            {platforms.map((platform) => (
              <BundleDepPackage
                key={platform.id}
                tag={platform.id}
                warning={
                  platform.hasLauncher
                    ? undefined
                    : installerVersion
                    ? `Launcher ${installerVersion} has no installer for this platform`
                    : 'No launcher version selected'
                }
                onEdit={() =>
                  setUpdatePackageForm({
                    platform: platform.id,
                    file: bundle?.dependencyPackages?.[platform.id] || null,
                  })
                }
                onRemove={
                  bundle?.dependencyPackages?.[platform.id]
                    ? () => setBundleDepPackage(platform.id, null)
                    : undefined
                }
              >
                {bundle?.dependencyPackages?.[platform.id]}
              </BundleDepPackage>
            ))}
          </FormLayout>
        )}
      </BorderedSection>
    </>
  )
}

export default BundleDeps
