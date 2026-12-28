import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'

type AddonLike = { name: string }

// Selects the addon of a link (?addon=). The addon list scrolls to it.
function useAddonSelection<T extends AddonLike>(
  addons: T[],
  setAddons: React.Dispatch<React.SetStateAction<T[]>>,
  deps: any[] = [],
) {
  const [searchParams, setSearchParams] = useSearchParams()

  useEffect(() => {
    if (!addons.length) return
    const addonParam = searchParams.get('addon')
    if (!addonParam) return

    const addon = addons.find((a) => a.name === addonParam)
    if (addon) setAddons([addon])

    searchParams.delete('addon')
    setSearchParams(searchParams)
  }, [addons, setAddons, ...deps])
}

export default useAddonSelection
