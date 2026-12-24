import styled, { css } from 'styled-components'
import { Splitter } from '@shared/components/Splitter'
import { theme } from '@ynput/ayon-react-components'

export const FormSplitter = styled(Splitter)`
  flex: 1;
  min-height: 0;
  width: 100%;
  overflow: hidden;
`

// same panel surface as the lists and overview pages
const panelSurface = css`
  background-color: var(--md-sys-color-surface-container-low);
  border-radius: var(--border-radius-m);
  padding: var(--padding-m);
`

export const AddonsPanel = styled.div`
  ${panelSurface}
  display: flex;
  flex-direction: column;
  gap: var(--base-gap-small);
  height: 100%;
  min-width: 0;
  overflow: hidden;
`

export const AddonsHeader = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--base-gap-small);
  min-height: 32px;

  & > .search-input {
    flex: 1;
    min-width: 160px;
    max-width: 240px;
    margin-left: auto;
  }
`

export const AddonsTitle = styled.span`
  display: flex;
  align-items: center;
  ${theme.labelLarge}
  height: 32px;
  padding-left: 4px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`

export const AddonsList = styled.div`
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
`

// like the lists and review details: the panel is the card, its groups are plain, with a title,
// and a divider between them
export const DetailsCards = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow-y: auto;
  ${panelSurface}
  padding: 0 0 var(--padding-m);

  & > * {
    flex: none;
    border: none;
    border-radius: 0;
    padding: var(--padding-m) var(--padding-m) 0;
  }

  & > * + * {
    margin-top: var(--padding-m);
    border-top: 1px solid var(--md-sys-color-outline-variant);
  }

  /* the group title (the description has none while it is edited) */
  & > * > :first-child:has(+ *) {
    min-height: 0;
    margin-top: 4px;
    padding: 4px 0 8px;

    span {
      font-weight: 600;
      color: var(--md-sys-color-on-surface);
    }
  }

  & > * > .with-padding {
    padding: 0;
  }
`

// grid of the details panel attribute rows
export const FieldRow = styled.div`
  display: grid;
  grid-template-columns: minmax(120px, 1fr) minmax(0, 2fr);
  column-gap: 4px;
  align-items: center;
  min-height: 32px;

  .field {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
    min-width: 0;
  }
`

export const FieldGrow = styled.div`
  flex: 1;
  min-width: 0;

  & > * {
    width: 100%;
  }
`

export const FieldText = styled.span`
  color: var(--md-sys-color-on-surface);
  font-size: 14px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`

export const BundleNameInput = styled.div<{ $hasError?: boolean }>`
  flex: 1;
  input {
    width: 100%;
  }

  input {
    ${({ $hasError }) =>
      $hasError &&
      `
      outline: 1px solid var(--color-hl-error);
    `}
  }
`

export const SearchHintText = styled.span`
  grid-column: 1 / -1;
  font-size: 12px;
  color: var(--md-sys-color-outline);
  height: 16px;
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 4px;
  margin-left: 3px;
`

export const SearchHintLink = styled.a`
  cursor: pointer;
  text-decoration: underline;
  color: inherit;
`
