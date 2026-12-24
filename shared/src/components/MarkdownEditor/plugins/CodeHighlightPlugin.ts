import { useEffect } from 'react'
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext'
// prism with our languages, registered on the prism instance lexical uses
import { loadPrism } from '../code/loadPrism'

// Syntax highlighting of code blocks with prism, coloured by the `token` classes in the theme.
// Prism is a large download, so highlighting starts once it has loaded; registering marks the code
// blocks already in the editor for highlighting too.
const CodeHighlightPlugin = () => {
  const [editor] = useLexicalComposerContext()
  useEffect(() => {
    let active = true
    let unregister: (() => void) | undefined
    // prism first: the dev server's pre-bundled @lexical/code-prism runs prism language files
    // before the prism core, which throws "Prism is not defined" unless the core ran already
    loadPrism()
      .then(() => import('@lexical/code-prism'))
      .then(
        ({ PrismTokenizer, registerCodeHighlighting }) => {
          if (!active) return
          // no default language: a plain ``` block stays plain instead of getting a language written into it
          unregister = registerCodeHighlighting(editor, {
            ...PrismTokenizer,
            defaultLanguage: null,
          })
        },
        () => {},
      )
    return () => {
      active = false
      unregister?.()
    }
  }, [editor])
  return null
}

export default CodeHighlightPlugin
