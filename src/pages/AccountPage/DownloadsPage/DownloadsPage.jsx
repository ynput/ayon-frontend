import useGetInstallerDownload from '@components/InstallerDownload/useGetInstallerDownload'
import * as Styled from './DownloadsPage.styled'
import { Panel, Section } from '@ynput/ayon-react-components'
import InstallerProdCard from '@components/InstallerDownload/InstallerProdCard/InstallerProdCard'
import PlatformVariantIcon from '@components/InstallerDownload/PlatformVariantIcon'
import {
  comparePlatformTags,
  getInstallerVariantLabel,
  getManifestPlatformTag,
  getPlatformTagLabel,
} from '@helpers/platformTags'

const DownloadsPage = () => {
  //  production installers grouped by platform
  //  non-production installers grouped by version
  //  each platform can have more variants (Linux distributions, CPU architectures)
  const {
    prodInstallers,
    allInstallers,
    installerVersion,
    platform,
    userInstaller,
    handleDownload,
  } = useGetInstallerDownload()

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
                version={installerVersion}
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
                <Styled.Installer key={version}>
                  <span className="version">{version}</span>
                  <Styled.Platforms>
                    {[...installers]
                      .sort((a, b) =>
                        comparePlatformTags(getManifestPlatformTag(a), getManifestPlatformTag(b)),
                      )
                      .map((installer) => {
                        const tag = getManifestPlatformTag(installer)
                        const label = getInstallerVariantLabel(tag)
                        return (
                          <Styled.PlatformButton
                            key={installer.filename}
                            onClick={() => handleDownload(installer.sources, installer.filename)}
                            data-tooltip={`${getPlatformTagLabel(tag)}: ${installer.filename}`}
                            data-tooltip-delay={300}
                          >
                            <PlatformVariantIcon
                              platform={installer.platform}
                              distro={installer.distro}
                            />
                            <span>{label}</span>
                          </Styled.PlatformButton>
                        )
                      })}
                  </Styled.Platforms>
                </Styled.Installer>
              ))}
            </Styled.All>
          </Panel>
        </Styled.Container>
      </Section>
    </main>
  )
}

export default DownloadsPage
