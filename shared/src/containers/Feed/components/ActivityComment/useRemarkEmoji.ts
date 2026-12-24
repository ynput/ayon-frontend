import { useEffect, useState } from 'react'
import type remarkEmojiType from 'remark-emoji'

let remarkEmoji: typeof remarkEmojiType | undefined

/**
 * The remark plugin that turns `:thumbsup:` into the emoji, for a text that has one. Its emoji list
 * is 40 KB and the editor writes emoji as characters, so it only loads when it is needed; the text
 * shows as it is until then.
 */
export const useRemarkEmoji = (text: string) => {
  const hasShortcode = /:[+\w-]+:/.test(text)
  const [plugin, setPlugin] = useState(() => remarkEmoji)

  useEffect(() => {
    if (!hasShortcode || plugin) return
    import('remark-emoji').then(
      (module) => {
        remarkEmoji = module.default
        setPlugin(() => remarkEmoji)
      },
      () => {},
    )
  }, [hasShortcode, plugin])

  return hasShortcode ? plugin : undefined
}
