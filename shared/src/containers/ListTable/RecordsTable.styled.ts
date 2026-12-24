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

  /* a mark in front of rows with changes: unsaved, or made in the studio or the project */
  .table-list-row {
    &.changed {
      --row-mark-color: var(--color-changed);
    }

    &.changed-studio {
      --row-mark-color: var(--color-hl-studio);
    }

    &.changed-project {
      --row-mark-color: var(--color-hl-project);
    }

    &.changed,
    &.changed-studio,
    &.changed-project {
      td:first-child .inner-td {
        box-shadow: inset 4px 0 0 var(--row-mark-color);
      }
    }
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
