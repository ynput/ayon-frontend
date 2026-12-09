import styled from 'styled-components'
import { Thumbnail } from '@shared/components'

// comment specific cell looks. The table itself is ListTable's data variant.
export const Wrapper = styled.div`
  height: 100%;
  min-height: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;

  .icon {
    font-size: 18px;
  }

  .ellipsis {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex-shrink: 0;
  }
`

export const EntityThumbnail = styled(Thumbnail)`
  width: 24px;
  min-width: 24px;
  height: 18px;
  margin: 0;
  border-radius: var(--border-radius-m);
  flex-shrink: 0;

  .icon {
    font-size: 16px;
  }
`
