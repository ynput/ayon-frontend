import { useEffect, useState } from 'react'
import { nextTitleId, removeDocumentTitle, setDocumentTitle } from './documentTitles'

type DocumentProps = {
  title: string
}

const DocumentTitle = ({ title }: DocumentProps) => {
  const [id] = useState(nextTitleId)

  useEffect(() => {
    setDocumentTitle(id, title)
  }, [id, title])

  useEffect(() => () => removeDocumentTitle(id), [id])

  return null
}

export default DocumentTitle
