import { Panel, Section } from '@ynput/ayon-react-components'
import React, { useState } from 'react'
import type { SortingState } from '@tanstack/react-table'
import BundlesAddonList from './BundlesAddonList'
import { Addon } from '@pages/SettingsPage/Bundles/types.ts'

type Bundle = {
  name: string
  installerVersion?: string | null
  addons?: Record<string, string | null>
}

type BundleCompareProps = {
  bundles?: Bundle[]
  addons: Addon[]
}

const BundleCompare: React.FC<BundleCompareProps> = ({ bundles = [], addons }) => {
  // for each bundle, in addons check if the same addon has a different version in another bundle
  // if so, set a flag on the addon to show it's different
  const diffAddonVersions: string[] = []
  // one sort for all the lists, so an addon is on the same row in each
  const [sorting, setSorting] = useState<SortingState>([])
  const bundlesAddons: Array<Record<string, string | null>> = bundles.map((b) => b.addons || {})

  addons.forEach(({ name }) => {
    // from addons get all the versions of that addon
    const versions = bundlesAddons.map((addonMap) => addonMap[name])
    // check to see if all the versions are the same
    const allSame = versions.every((v) => v === versions[0])

    if (!allSame) {
      diffAddonVersions.push(name)
    }
  })

  const [selectedAddons, setSelectedAddons] = useState<any[]>([])

  // when one list scrolls, the others follow
  const handleScroll = (e: React.UIEvent<HTMLElement>) => {
    const list = e.target as HTMLElement
    if (list.getAttribute('role') !== 'grid') return
    e.currentTarget.querySelectorAll('[role="grid"]').forEach((other) => {
      if (other !== list) other.scrollTop = list.scrollTop
    })
  }

  return (
    <Section
      direction="row"
      style={{ alignItems: 'flex-start', overflow: 'auto' }}
      onScrollCapture={handleScroll}
    >
      {bundles.map((bundle) => (
        <Panel key={bundle.name} style={{ overflow: 'hidden', height: '100%' }}>
          <h2>{bundle.name}</h2>
          <span>Installer: {bundle.installerVersion}</span>
          <BundlesAddonList
            readOnly
            formData={bundle}
            setFormData={() => {}}
            setSelected={setSelectedAddons}
            selected={selectedAddons}
            diffAddonVersions={diffAddonVersions}
            sorting={sorting}
            onSortingChange={setSorting}
          />
        </Panel>
      ))}
    </Section>
  )
}

export default BundleCompare
