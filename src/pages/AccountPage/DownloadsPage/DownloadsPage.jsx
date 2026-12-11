import useGetInstallerDownload from '@components/InstallerDownload/useGetInstallerDownload'
import * as Styled from './DownloadsPage.styled'
import { Button, Panel, Section } from '@ynput/ayon-react-components'
import InstallerProdCard from '@components/InstallerDownload/InstallerProdCard/InstallerProdCard'

import { getPlatformIcon } from './DownloadsPageHelpers'
import {
  getManifestPlatformTag,
  getPlatformTagLabel,
  getPlatformTagVariantLabel,
} from '@helpers/platformTags'

const DownloadsPage = () => {
  //  production installers grouped by platform
  //  non-production installers grouped by version
  //  each platform can have more variants (Linux distributions, CPU architectures)
  const { prodInstallers, allInstallers, platform, userInstaller, handleDownload } =
    useGetInstallerDownload()

  const platforms = ['windows', 'darwin', 'linux']

  return (
    <main>
      <Section>
        <Styled.Container>
          <Styled.Header>
            {platforms.map((p) => (
              <InstallerProdCard
                key={p}
                platform={p}
                isFeatured={p === platform}
                installers={prodInstallers[p]}
                recommendedFilename={userInstaller?.filename}
                onInstall={(installer) => handleDownload(installer.sources, installer.filename)}
              />
            ))}
          </Styled.Header>
          <Panel style={{ overflow: 'auto' }}>
            <h2>All versions</h2>
            <Styled.All>
              {Object.entries(allInstallers).map(([version, installers]) => (
                <div key={version}>
                  <Styled.Installer variant="text">
                    <span>
                      {installers[0] && installers[0].filename?.split(version)[0] + version}
                    </span>
                    <Styled.Platforms>
                      {installers.map((installer) => {
                        const tag = getManifestPlatformTag(installer)
                        const variantLabel = getPlatformTagVariantLabel(tag)
                        return (
                          <Button
                            key={installer.filename}
                            onClick={() => handleDownload(installer.sources, installer.filename)}
                            variant="text"
                            data-tooltip={`${getPlatformTagLabel(tag)}: ${installer.filename}`}
                            data-tooltip-delay={300}
                            style={{
                              order:
                                installer.platform === 'windows'
                                  ? 0
                                  : installer.platform === 'darwin'
                                  ? 1
                                  : 2,
                            }}
                          >
                            {getPlatformIcon(installer.platform)}
                            {variantLabel && (
                              <Styled.VariantLabel>{variantLabel}</Styled.VariantLabel>
                            )}
                          </Button>
                        )
                      })}
                    </Styled.Platforms>
                  </Styled.Installer>
                </div>
              ))}
            </Styled.All>
          </Panel>
        </Styled.Container>
      </Section>
    </main>
  )
}

export default DownloadsPage
