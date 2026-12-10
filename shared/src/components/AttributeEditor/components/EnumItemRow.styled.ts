import styled from 'styled-components'

export const EnumItemRow = styled.div`
  display: flex;
  align-items: center;
  gap: var(--base-gap-small);
  overflow: hidden;
  height: 20px;
  flex: none;

  .label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  img {
    width: 20px;
    height: 20px;
    object-fit: cover;

    &.circle {
      border-radius: 50%;
    }
  }

  .icon-slot {
    flex: none;
    width: 20px;
  }
`
