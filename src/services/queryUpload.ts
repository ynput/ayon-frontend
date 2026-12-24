import { onUploadFinished, onUploadProgress } from '@state/context'
import { normalizeQueryError } from '@shared/api/base/queryError'
import type { AxiosRequestConfig } from 'axios'
import type { BaseQueryApi, FetchBaseQueryError } from '@reduxjs/toolkit/query'

// a file picked by the user (data) or one the server downloads itself (url)
export interface UploadFile {
  data?: File
  url?: string | null
  name?: string
  version?: string
}

export interface UploadArg {
  files: UploadFile[]
  isNameEndpoint?: boolean
  abortController?: AbortController
}

export interface UploadResult {
  eventId: string | null
  file: UploadFile
  error?: FetchBaseQueryError
}

interface UploadOptions {
  endpoint: string
  method?: 'put' | 'post'
  overwrite?: boolean
}

const queryUpload = async (
  arg: UploadArg,
  api: Pick<BaseQueryApi, 'dispatch'>,
  { endpoint, method = 'put', overwrite = false }: UploadOptions,
) => {
  // isNameEndpoint is used to determine if the endpoint has the name of the file in the url
  const { files, isNameEndpoint, abortController } = arg
  const { dispatch } = api
  // axios loads with the first upload: this endpoint is part of the start up bundle
  const { default: axios } = await import('@shared/util/axios')

  const cancelToken = axios.CancelToken
  const cancelTokenSource = cancelToken.source()

  const results: UploadResult[] = []

  let index = 0
  for (const file of files) {
    try {
      const opts: AxiosRequestConfig = {
        signal: abortController?.signal,
        cancelToken: cancelTokenSource.token,
        onUploadProgress: (e) =>
          dispatch(
            onUploadProgress({
              progress: { loaded: e.loaded, total: e.total },
              index: index + 1,
              filesTotal: files.length,
            }),
          ),
      }

      let fullEndpoint = endpoint

      if (isNameEndpoint && !file.url) {
        // file is actually a name
        fullEndpoint += `/${file.data?.name}`
      }

      if (file.url) {
        // file is actually a url
        fullEndpoint += `?url=${file.url}`
      }

      if (file.name) {
        fullEndpoint += `&addonName=${file.name}`
      }

      if (file.version) {
        fullEndpoint += `&addonVersion=${file.version}`
      }

      if (overwrite) {
        if (file.url) {
          fullEndpoint += `&overwrite=true`
        } else {
          fullEndpoint += `?overwrite=true`
        }
      }

      const axiosMethod = method === 'put' ? axios.put : axios.post

      const res = await axiosMethod(fullEndpoint, file.data, opts)
      index++

      if (res.data) {
        results.push({ eventId: res.data.eventId, file })
      }
    } catch (error) {
      console.error(error)
      results.push({
        eventId: null,
        file,
        error: normalizeQueryError(error),
      })
    }
  }

  // reset loading progress
  dispatch(onUploadFinished())

  return { data: results }
}

export default queryUpload
