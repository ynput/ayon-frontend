import { gqlApi } from '@shared/api/generated'

/**
 * Whether a launcher action still waits for a launcher. The launcher takes the action from the server
 * as the first thing it does. The token is the one in the action's `ayon-launcher://` link.
 */
export const isLauncherActionPending = (token: string, user: string) => async (dispatch: any) => {
  const { data } = await dispatch(
    gqlApi.endpoints.GetLauncherActions.initiate(
      { user },
      { forceRefetch: true, subscribe: false },
    ),
  )
  const action = data?.events.edges.find(({ node }: any) => node.hash === token)
  return action?.node.status === 'pending'
}
