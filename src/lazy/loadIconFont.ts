/**
 * Loads ARC's full icon font. A production build starts with a small one that has only the icons
 * AYON's code names (vite-plugins/iconFont.ts); this one brings the rest, such as an icon picked for
 * a folder type. The browser prefers it once it is added.
 */
export const loadIconFont = async () => {
  if (import.meta.env.DEV) return
  const { default: url } = await import('virtual:full-icon-font')
  // low priority: the page's own code goes first
  const response = await fetch(url, { priority: 'low' })
  if (!response.ok) throw new Error(`The icon font did not load: ${response.status}`)
  const font = new FontFace('Material Symbols Outlined', await response.arrayBuffer(), {
    weight: '100 700',
  })
  document.fonts.add(await font.load())
}
