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
  comparePlatformTags,
  getInstallerVariantLabel,
  getManifestPlatformTag,
  getPlatformTagLabel,
  isGenericPlatformTag,
  resolveBundleDependencyPackage,
  sortPlatformTags,
} from '@helpers/platformTags'
import styled from 'styled-components'

const Message = styled.span`
  color: var(--md-sys-color-outline);
`

const GroupTitle = styled.span`
  margin-top: var(--base-gap-large);
  font-size: 12px;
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

  const dependencyPackages = useMemo(
    () => bundle?.dependencyPackages || {},
    [bundle?.dependencyPackages],
  )

  // a row for each installer (platform, distribution, architecture) of the bundle's launcher
  // version with the package it gets: its own key, or the first fallback key with a package
  // built for it (keys with a package of another distribution or architecture are skipped)
  const launcherRows = useMemo(() => {
    const rows = new Map()
    for (const installer of installers) {
      if (!installerVersion || installer.version !== installerVersion) continue
      const tag = getManifestPlatformTag(installer)
      if (!rows.has(tag)) rows.set(tag, { tag, installer: installer.filename })
    }
    return [...rows.values()]
      .sort((a, b) => comparePlatformTags(a.tag, b.tag))
      .map((row) => {
        const { match, skipped } = resolveBundleDependencyPackage(
          row.tag,
          dependencyPackages,
          packages,
        )
        return { ...row, resolved: match, skipped }
      })
  }, [installers, installerVersion, dependencyPackages, packages])

  // keys with a package that are not a launcher's own key: fallback keys used by some
  // launchers (plain platform keys are also read by older launchers) and unused keys (warning)
  const otherRows = useMemo(() => {
    const launcherTags = launcherRows.map((row) => row.tag)
    const launcherPlatforms = launcherTags.map((tag) => tag.split('-')[0])
    const rows = []
    for (const tag of sortPlatformTags(Object.keys(dependencyPackages))) {
      if (!dependencyPackages[tag] || launcherTags.includes(tag)) continue
      const usedBy = launcherRows
        .filter((row) => row.resolved?.key === tag)
        .map((row) => getInstallerVariantLabel(row.tag))
      const forOlderLaunchers = isGenericPlatformTag(tag) && launcherPlatforms.includes(tag)
      // the panel is narrow: count in the row, names in the tooltip
      const users =
        usedBy.length === 1 ? [usedBy[0]] : usedBy.length ? [`${usedBy.length} variants`] : []
      if (forOlderLaunchers) users.push('older launchers')
      const allUsers = [...usedBy, ...(forOlderLaunchers ? ['older launchers'] : [])]
      rows.push({
        tag,
        packageName: dependencyPackages[tag],
        note: users.length ? `For ${users.join(', ')}` : 'Not used',
        noteTooltip: allUsers.length ? `Used by ${allUsers.join(', ')}` : '',
        isUsed: usedBy.length > 0 || forOlderLaunchers,
      })
    }
    return rows
  }, [launcherRows, dependencyPackages])

  // packages of fallback keys built for another variant, the launcher does not use them
  const getSkippedWarning = (skipped) =>
    skipped.length
      ? skipped
          .map(
            ({ key, packageTag }) =>
              `Package of ${getPlatformTagLabel(
                key,
              )} is skipped, it is built for ${getPlatformTagLabel(packageTag)}`,
          )
          .join('. ')
      : undefined

  const editPackage = (tag) =>
    setUpdatePackageForm({ platform: tag, file: dependencyPackages[tag] || null })

  const renderKeyRow = (row, warning) => (
    <BundleDepPackage
      key={row.tag}
      tag={row.tag}
      packageName={row.packageName}
      note={row.note}
      noteTooltip={row.noteTooltip}
      warning={warning}
      onEdit={() => editPackage(row.tag)}
      onRemove={() => setBundleDepPackage(row.tag, null)}
    />
  )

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
            {!launcherRows.length && (
              <Message>
                {installerVersion
                  ? `No installers of launcher ${installerVersion} found.`
                  : 'Select a launcher version to set its dependency packages.'}
              </Message>
            )}
            {launcherRows.map(({ tag, installer, resolved, skipped }) => {
              const isOwn = resolved?.key === tag
              return (
                <BundleDepPackage
                  key={tag}
                  tag={tag}
                  installer={installer}
                  packageName={resolved?.packageName}
                  packageSource={resolved && !isOwn ? getPlatformTagLabel(resolved.key) : null}
                  warning={getSkippedWarning(skipped)}
                  onEdit={() => editPackage(tag)}
                  onRemove={isOwn ? () => setBundleDepPackage(tag, null) : undefined}
                />
              )
            })}
            {!!otherRows.length && <GroupTitle>Others</GroupTitle>}
            {otherRows.map((row) =>
              renderKeyRow(
                row,
                row.isUsed
                  ? undefined
                  : installerVersion
                  ? `No installer of launcher ${installerVersion} uses this key`
                  : 'No launcher version selected',
              ),
            )}
          </FormLayout>
        )}
      </BorderedSection>
    </>
  )
}

export default BundleDeps
