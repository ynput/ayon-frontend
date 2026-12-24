import type { WorkfilePatchModel } from '@shared/api'
import api from '../getWorkfiles'

interface UpdateWorkfileArg {
  projectName: string
  workfileId: string
  patch: WorkfilePatchModel
}

const updateWorkfileApi = api.injectEndpoints({
  endpoints: (build) => ({
    updateWorkfile: build.mutation<void, UpdateWorkfileArg>({
      query: ({ projectName, workfileId, patch }) => ({
        url: `/api/projects/${projectName}/workfiles/${workfileId}`,
        method: 'PATCH',
        body: patch,
      }),
      invalidatesTags: (_result, _error, { workfileId }) => [
        { type: 'workfile', id: workfileId },
        { type: 'workfile', id: 'LIST' },
      ],
    }),
  }),
  overrideExisting: true,
})

export const { useUpdateWorkfileMutation } = updateWorkfileApi
