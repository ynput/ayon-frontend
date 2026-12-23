import { useState } from 'react'
import styled from 'styled-components'
import { closeShare } from '@state/context'
import { useAppDispatch, useAppSelector } from '@state/store'
import { Button, Dialog } from '@ynput/ayon-react-components'
import { copyToClipboard } from '@shared/util'

const ShareStyled = styled.div`
  padding: 16px;

  background-color: var(--panel-background);
  border-radius: 3px;
  position: relative;
  display: flex;
  justify-content: center;
  max-width: fit-content;
  padding-right: 64px;

  /* top right corner */
  button {
    position: absolute;
    top: 16px;
    right: 8px;
  }

  pre {
    background-color: var(--panel-background);
    padding: 16px;
    border-radius: 3px;
    margin-top: 0;
  }

  background-color: unset;
  padding-right: 48px;

  button {
    background-color: var(--panel-background);
  }

  img {
    max-width: 30vw;
    box-shadow: 0 0 10px 0px var(--panel-background);
  }

  /* if panel is url link */
  :has(> span) {
    background-color: var(--panel-background);
    padding: 16px 48px 16px 16px;

    button {
      padding: 0;
      top: 50%;
      transform: translateY(-50%);
    }
  }
`

const ShareTabs = styled.div`
  display: flex;
  gap: var(--base-gap-small);
  margin-bottom: var(--padding-m);
`

const ShareDialog = () => {
  const [tab, setTab] = useState('text')
  const dispatch = useAppDispatch()
  const share = useAppSelector((state) => state.context.share)
  const { name, data, img, link } = share

  if (!name || !data) return null

  const convertToBlob = async (base64: string) => {
    const res = await fetch(base64)
    return res.blob()
  }

  const copyImage = async (img: string) => {
    const blob = await convertToBlob(img)
    // copies image to clipboard
    await navigator.clipboard?.write([new ClipboardItem({ [blob.type]: blob })])
  }

  const string = JSON.stringify(data, null, 2).replace(/"/g, '').replace(/{|}/g, '').slice(1, -1)
  return (
    <Dialog header={`Share: ${name}`} size="lg" isOpen onClose={() => dispatch(closeShare())}>
      <ShareStyled>
        <span>{link}</span>
        <Button icon="content_copy" onClick={() => copyToClipboard(link ?? '')} />
      </ShareStyled>
      <br />
      <ShareTabs role="tablist">
        <Button
          role="tab"
          variant="text"
          label="Text"
          selected={tab === 'text'}
          aria-selected={tab === 'text'}
          onClick={() => setTab('text')}
        />
        <Button
          role="tab"
          variant="text"
          label="Image"
          selected={tab === 'image'}
          aria-selected={tab === 'image'}
          onClick={() => setTab('image')}
        />
      </ShareTabs>
      {tab === 'text' ? (
        <ShareStyled>
          <pre>{string}</pre>
          <Button icon="content_copy" onClick={() => copyToClipboard(string)} />
        </ShareStyled>
      ) : (
        <ShareStyled>
          <img src={img ?? undefined} />
          <Button icon="content_copy" onClick={() => img && copyImage(img)} />
        </ShareStyled>
      )}
    </Dialog>
  )
}

export default ShareDialog
