// The document title of the mounted DocumentTitle components: the one that mounted last (the
// deepest on a page) wins, and AYON is the title when there is none.
const DEFAULT_TITLE = 'AYON'
const titles = new Map<number, string>()
let lastId = 0

export const nextTitleId = () => ++lastId

const apply = () => {
  let title = DEFAULT_TITLE
  let latest = -1
  for (const [id, value] of titles) {
    if (id > latest && value) {
      latest = id
      title = value
    }
  }
  if (document.title !== title) document.title = title
}

export const setDocumentTitle = (id: number, title: string) => {
  titles.set(id, title)
  apply()
}

export const removeDocumentTitle = (id: number) => {
  titles.delete(id)
  apply()
}
