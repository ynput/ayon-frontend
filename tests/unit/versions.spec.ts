import { expect, test } from '@playwright/test'
import coerce from 'semver/functions/coerce'
import gte from 'semver/functions/gte'
import { getReleaseVersion, isVersionAtLeast } from '../../shared/src/util/versions'

const VERSIONS = [
  '0.0.0',
  '0.9.12',
  '1.0.0',
  '1.0.0-dev',
  '1.0.0-dev.1',
  '1.0.0-dev.2',
  '1.0.0-dev.10',
  '1.0.0-1',
  '1.0.0-beta.dev',
  '1.0.0-rc-1',
  '1.0.0+build.5',
  '1.0.0-dev+build',
  '1.0.1',
  '1.2.0',
  '1.10.0',
  '1.10.0-dev',
  '1.6.9',
  '2.0.0-0',
  'v2.0.0',
  '10.0.0',
]

test('compares versions like semver', () => {
  for (const version of VERSIONS)
    for (const minVersion of VERSIONS)
      expect(isVersionAtLeast(version, minVersion), `${version} >= ${minVersion}`).toBe(
        gte(version, minVersion),
      )
})

test('throws for what is not a version, like semver', () => {
  for (const version of ['', 'dev', '1.0', '1.0.0.0', '1.0.0-']) {
    expect(() => gte(version, '1.0.0'), version).toThrow()
    expect(() => isVersionAtLeast(version, '1.0.0'), version).toThrow()
  }
})

test('takes the release out of a version like semver', () => {
  for (const version of [...VERSIONS, '1.0', '1', 'dev', 'release 1.4', '1.0.0.7', 'v3'])
    expect(getReleaseVersion(version), version).toBe(coerce(version)?.version ?? '0.0.0')
})
