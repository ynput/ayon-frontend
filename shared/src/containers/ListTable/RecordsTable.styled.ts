import styled from 'styled-components'

export const Wrapper = styled.div`
  position: relative;
  flex: 1;
  min-width: 0;
  min-height: 0;
  height: 100%;
  --data-row-divider: 1px solid var(--color-table-border);

  .ellipsis {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* a gap between the shimmering rows, or they read as one block */
  .table-list-row.loading {
    height: calc(var(--data-row-height) - 4px);
    margin-top: 2px;
    --data-row-divider: 0;
  }

  &.stale tbody {
    opacity: 0.6;
  }

  .inner-td {
    white-space: nowrap;
  }

  &:not(.selectable) .inner-td {
    cursor: default;
  }
`

export const EmptyMessage = styled.div`
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  max-width: 100%;
  padding: var(--padding-l);
  text-align: center;
  color: var(--md-sys-color-outline);
`
