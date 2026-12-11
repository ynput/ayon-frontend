import { BorderedSection, FormLayout, Dialog, Dropdown } from '@ynput/ayon-react-components'
import React, { useMemo, useState } from 'react'
import BundleDepPackage from './BundleDepPackage'
import { useUpdateBundleMutation } from '@shared/api'
import { toast } from 'react-toastify'
import { useListDependencyPackagesQuery } from '@queries/dependencyPackages/getDependencyPackages'
import BundleDepsPicker from './BundleDepsPicker'
import {
  PLATFORMS,
  getManifestPlatformTag,
  getPlatformTagLabel,
  isGenericPlatformTag,
  sortPlatformTags,
} from '@helpers/platformTags'

const BundleDeps = ({ bundle, onChange }) => {
  const initPackageForm = {
    platform: null,
    file: null,
  }
  const [updatePackageForm, setUpdatePackageForm] = useState(initPackageForm)

  // get dep packages from server
  const { data: { packages = [] } = {} } = useListDependencyPackagesQuery()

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
      toast.error('ERROR: Bundle Dependency Package not updated')
    }
  }

  // generic platforms are always shown, variants only when set on the bundle
  const platforms = useMemo(
    () =>
      sortPlatformTags([...PLATFORMS, ...Object.keys(bundle?.dependencyPackages || {})]).map(
        (tag) => ({
          id: tag,
          label: getPlatformTagLabel(tag),
          isVariant: !isGenericPlatformTag(tag),
        }),
      ),
    [bundle?.dependencyPackages],
  )

  // variants of uploaded packages that are not on the bundle yet
  const variantOptions = useMemo(
    () =>
      sortPlatformTags(packages.map((p) => getManifestPlatformTag(p)))
        .filter((tag) => !isGenericPlatformTag(tag) && !platforms.some((p) => p.id === tag))
        .map((tag) => ({ value: tag, label: getPlatformTagLabel(tag) })),
    [packages, platforms],
  )

  const handleAddVariant = (value) => {
    const tag = value?.[0]
    if (!tag) return
    // open the picker for the new variant, it is added once a package is picked
    setUpdatePackageForm({ platform: tag, file: null })
  }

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
            {platforms.map((platform) => (
              <BundleDepPackage
                key={platform.id}
                label={platform.label}
                onEdit={() =>
                  setUpdatePackageForm({
                    platform: platform.id,
                    file: bundle?.dependencyPackages?.[platform.id] || null,
                  })
                }
                onRemove={
                  platform.isVariant ? () => setBundleDepPackage(platform.id, null) : undefined
                }
              >
                {bundle?.dependencyPackages?.[platform.id]}
              </BundleDepPackage>
            ))}
            {!!variantOptions.length && (
              <Dropdown
                value={[]}
                options={variantOptions}
                onChange={handleAddVariant}
                placeholder="Add platform variant..."
                data-tooltip="Use a different dependency package for a Linux distribution or a CPU architecture"
                widthExpand
              />
            )}
          </FormLayout>
        )}
      </BorderedSection>
    </>
  )
}

export default BundleDeps
