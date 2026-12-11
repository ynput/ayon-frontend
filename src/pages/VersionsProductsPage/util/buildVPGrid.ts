// transforms data for the grid tiles
import { HERO_SYMBOL } from './buildVPRows'
import { ProductsMap, VersionsMap } from './buildVPMaps'
import { getEntityThumbnailUrl, getEntityFilmstripUrl } from '@shared/util'
import type { ProjectContextValue } from '@shared/context'

type EntityGridNode = {
  id: string
  entityType: 'product' | 'version'
  header: string
  path: string // shows on hover
  title: string // top left
  icon: string // product type icon
  status: string
  author?: string | null
  isPlayable: boolean
  thumbnailUrl: string | undefined
  filmstripUrl?: string | null
  versions?: string[]
  groups?: { value?: string; hasNextPage?: string }[] // grouping metadata
}

const buildProductsGrid = (
  productsMap: ProductsMap,
  projectName: string,
  getProductType: ProjectContextValue['getProductType'],
): EntityGridNode[] => {
  return Array.from(productsMap.values()).map((product) => {
    const featuredVersion = product.featuredVersion?.name

    return {
      id: product.id,
      entityType: 'product',
      header: product.parents[product.parents.length - 1],
      path: product.parents.slice(0, -1).join('/'),
      title: product.name,
      icon: getProductType(product.productType).icon,
      status: product.featuredVersion?.status || 'unknown',
      versions: product.versions
        .toSorted((a, b) => {
          // does it match featured version?
          if (a.name === featuredVersion) return 1
          if (b.name === featuredVersion) return -1
          return 0
        })
        .map((v) => `${v.name} ${v.heroVersionId ? HERO_SYMBOL : ''}`),
      isPlayable: product.featuredVersion?.hasReviewables || false,
      thumbnailUrl: product.featuredVersion
        ? getEntityThumbnailUrl({
            projectName,
            entityType: 'version',
            entityId: product.featuredVersion.id,
            thumbnailHash: product.featuredVersion.thumbnailHash,
          }) ?? undefined
        : undefined,
      filmstripUrl: product.featuredVersion?.hasReviewables
        ? getEntityFilmstripUrl({
            projectName,
            entityType: 'version',
            entityId: product.featuredVersion.id,
            thumbnailHash: product.featuredVersion.thumbnailHash,
          })
        : null,
    }
  })
}

const buildVersionsGrid = (
  versionsMap: VersionsMap,
  projectName: string,
  getProductType: ProjectContextValue['getProductType'],
): EntityGridNode[] => {
  return Array.from(versionsMap.values()).map((version) => {
    return {
      id: version.id,
      entityType: 'version',
      header: version.parents[version.parents.length - 2],
      path: version.parents.slice(0, -2).join('/'),
      title: version.product.name,
      icon: getProductType(version.product.productType).icon,
      status: version.status,
      versions: [`${version.name} ${version.heroVersionId ? HERO_SYMBOL : ''}`],
      isPlayable: version.hasReviewables,
      thumbnailUrl:
        getEntityThumbnailUrl({
          projectName,
          entityType: 'version',
          entityId: version.id,
          thumbnailHash: version.thumbnailHash,
        }) ?? undefined,
      filmstripUrl: version.hasReviewables
        ? getEntityFilmstripUrl({
            projectName,
            entityType: 'version',
            entityId: version.id,
            thumbnailHash: version.thumbnailHash,
          })
        : null,
      groups: version.groups,
    }
  })
}

type Props = {
  productsMap: ProductsMap
  versionsMap: VersionsMap
  showProducts: boolean
  projectName: string
  getProductType: ProjectContextValue['getProductType']
}

export const buildVPGrid = ({
  productsMap,
  versionsMap,
  showProducts,
  projectName,
  getProductType,
}: Props) => {
  if (showProducts) {
    return buildProductsGrid(productsMap, projectName, getProductType)
  } else {
    return buildVersionsGrid(versionsMap, projectName, getProductType)
  }
}
