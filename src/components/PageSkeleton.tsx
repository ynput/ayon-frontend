import styled from 'styled-components'

// A page loading inside AYON's frame shows this in the page's own area: the sidebar and the top
// bar stay as they are (review, 2026-12-07). `LoadingPage` covers the whole window, for what has
// no frame yet (signing in, the server restarting) or is the whole window (a review session).

const Page = styled.div`
  flex: 1;
  /* the page's whole area, also in a row that centres its children (Home's addon pages) */
  align-self: stretch;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
`

// as the page's tab row (`AppNavLinks`): the same height and the line the tabs stand on
const Tabs = styled.div`
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: var(--base-gap-small);
  height: 40px;
  padding: 6px 8px 4px;
  box-shadow: inset 0 -1px 0 0 var(--md-sys-color-outline-variant);

  & > div {
    width: 88px;
    height: 26px;
    border-radius: var(--border-radius-m);
  }
`

const Body = styled.div`
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: var(--base-gap-large);
  padding: 8px;
`

const Toolbar = styled.div`
  flex-shrink: 0;
  width: min(560px, 100%);
  height: 32px;
  border-radius: var(--border-radius-m);
`

const Content = styled.div`
  flex: 1;
  border-radius: var(--border-radius-m);
`

interface PageSkeletonProps {
  /** the page's tab row too: the whole page is loading, not only what is under its tabs */
  tabs?: boolean
}

/** A page's shape while it loads: a tab row (optional), a toolbar and its content. */
const PageSkeleton = ({ tabs }: PageSkeletonProps) => (
  // data-loading-page: the page load benchmarks (tests/performance) wait for this to go away
  <Page data-loading-page aria-busy="true" aria-label="Loading">
    {tabs && (
      <Tabs>
        {[0, 1, 2].map((i) => (
          <div key={i} className="loading" />
        ))}
      </Tabs>
    )}
    <Body>
      <Toolbar className="loading" />
      <Content className="loading" />
    </Body>
  </Page>
)

export default PageSkeleton
