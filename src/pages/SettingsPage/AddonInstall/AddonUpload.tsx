import { useEffect, useState, type ReactNode } from 'react'
import { Button, FileUpload, SaveButton, type FileUploadProps } from '@ynput/ayon-react-components'
import styled from 'styled-components'
import type { AxiosRequestConfig } from 'axios'
import type { DependencyPackage, Installer } from '@shared/api'
import {
  installersQueries,
  useCreateInstallerMutation,
  useUploadInstallersMutation,
} from '@queries/installers/updateInstallers'
import {
  useUploadDependencyPackagesMutation,
  useCreateDependencyPackageMutation,
} from '@queries/dependencyPackages/updateDependencyPackages'
import { onUploadFinished, onUploadProgress } from '@state/context'
import { useAppDispatch, useAppSelector } from '@state/store'
import type { UploadResult } from '@queries/queryUpload'
import axios from '@shared/util/axios'
import { getRequestErrorString } from '@shared/util'
import AddonManager from './AddonManager'

const StyledFooter = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
  align-items: flex-start;
  gap: var(--base-gap-large);

  div {
    display: flex;
    width: 100%;
    gap: var(--base-gap-small);

    & > * {
      flex: 1;
    }
  }
`

const StyledProgressBar = styled.hr<{ $progress: number }>`
  height: 4px;
  border-radius: 2px;
  background-color: var(--md-sys-color-primary-container);

  width: ${({ $progress }) => $progress}%;
  border: none;
  margin: 4px 0;

  transition: width 0.3s;
`

type CustomFile = FileUploadProps['files'][number]

export type AddonUploadType = 'addon' | 'installer' | 'package'

interface AddonUploadProps extends Partial<Omit<FileUploadProps, 'files' | 'setFiles'>> {
  onClose?: () => void
  type?: AddonUploadType
  // the ids of the install events of the uploaded addons
  onAddonInstall?: (eventIds: string[]) => void
  isInstalling?: boolean
  installError?: string
  // uploads as soon as files are dropped, without the footer's buttons
  dropOnly?: boolean
  abortController?: AbortController
  onUploadStateChange?: (isUploading: boolean) => void
  // which uploads "Manage uploads" lists
  manager?: string
  manageMode?: boolean
  setManageMode?: (manageMode: boolean) => void
}

const AddonUpload = ({
  onClose,
  type = 'addon',
  onAddonInstall,
  isInstalling,
  installError,
  dropOnly,
  abortController,
  onUploadStateChange,
  manager,
  manageMode,
  setManageMode,
  ...props
}: AddonUploadProps) => {
  const dispatch = useAppDispatch()
  const [files, setFiles] = useState<CustomFile[]>([])
  const [isUploading, setIsUploading] = useState(false)
  const [isComplete, setIsComplete] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const progress = useAppSelector((state) => state.context.uploadProgress)

  // Wrapping state callback to sync the parent uploading state
  const toggleIsUploading = (value: boolean) => {
    setIsUploading(value)
    onUploadStateChange?.(value)
  }

  // installers
  const [createInstaller] = useCreateInstallerMutation()
  const [uploadInstallers] = useUploadInstallersMutation()
  // upload packages
  const [createPackage] = useCreateDependencyPackageMutation()
  const [uploadPackages] = useUploadDependencyPackagesMutation()

  const typeLabel =
    type === 'package' ? 'dependency package' : type === 'addon' ? 'addon' : 'installer'

  // first create the installer using the .json file
  const handleCreateInstaller = async (files: CustomFile[]) => {
    console.log('progress: creating ' + type, files)
    try {
      // now extract the .json data as an object for each file
      for (const { file: jsonFile } of files) {
        const data = await new Promise<Installer | DependencyPackage>((resolve, reject) => {
          const reader = new FileReader()
          reader.readAsText(jsonFile)
          reader.onload = () => {
            try {
              const data = JSON.parse(reader.result as string)
              resolve(data)
            } catch (error) {
              reject(error)
            }
          }
          reader.onerror = () => {
            reject(reader.error)
          }
        })
        // Use the data object here
        if (type === 'package')
          await createPackage({ dependencyPackage: data as DependencyPackage }).unwrap()
        if (type === 'installer') {
          console.log('creating installer', data)
          await createInstaller({ installer: data as Installer }).unwrap()
          dispatch(
            installersQueries.util.updateQueryData('listInstallers', {}, (draft) => {
              draft.installers?.push(data as Installer)
            }),
          )
        }
      }

      console.log('finished: created ' + type)
      return true
    } catch (error) {
      toggleIsUploading(false)
      setErrorMessage(getRequestErrorString(error))
      return false
    }
  }

  // then upload the .exe file
  const handleUploadInstaller = async (files: CustomFile[]) => {
    const filesToUpload = files.map(({ file }) => ({ data: file }))
    console.log('progress: uploading ' + type, filesToUpload)
    try {
      let success = false
      let res: UploadResult[] = []
      if (type === 'installer') {
        res = await uploadInstallers({
          files: filesToUpload,
          isNameEndpoint: true,
          abortController,
        }).unwrap()
        success = true
      } else if (type === 'package') {
        res = await uploadPackages({
          files: filesToUpload,
          isNameEndpoint: true,
          abortController,
        }).unwrap()
        success = true
      }

      const error = res.find((r) => r?.error)?.error
      if (error) throw error

      console.log('finished: uploaded ' + type)
      return success
    } catch (error) {
      setErrorMessage(getRequestErrorString(error))
      return false
    }
  }

  const handleInstallerPackage = async () => {
    const jsonFiles = files.filter((file) => file.file.name?.endsWith('.json'))
    const installerFiles = files.filter((file) => !file.file.name?.endsWith('.json'))
    // first check that there are two files, one .exe and one .json
    if (!jsonFiles.length && !installerFiles.length) {
      console.log('wrong file types')
      setErrorMessage(`Please upload at least one installer or .json file`)
      return
    }

    // start loading
    toggleIsUploading(true)
    setIsComplete(false)
    setErrorMessage(null)

    const onError = () => {
      toggleIsUploading(false)
      setIsComplete(true)
    }

    if (jsonFiles.length) {
      // first create the installers
      const createRes = await handleCreateInstaller(jsonFiles)
      // exit if there was an error
      if (!createRes) {
        onError()
        return
      }
    }

    if (installerFiles.length) {
      const uploadRes = await handleUploadInstaller(installerFiles)
      // exit if there was an error
      if (!uploadRes) {
        onError()
        return
      }
    }

    // const both = jsonFiles.length && installerFiles.length

    // let message = ''
    // if (both) {
    //   message = type + 's created and uploaded'
    // } else if (jsonFiles.length) {
    //   message = type + 's created'
    // } else if (installerFiles.length) {
    //   message = type + 's uploaded'
    // }

    toggleIsUploading(false)
    setIsComplete(true)

    setFiles([])
  }

  const cancelToken = axios.CancelToken
  const cancelTokenSource = cancelToken.source()

  const handleAddonInstall = async () => {
    let index = 0
    const eventIds: string[] = []
    toggleIsUploading(true)
    try {
      for (const file of files) {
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

        const res = await axios.post('/api/addons/install', file.file, opts)
        if (res.data?.eventId) eventIds.push(res.data.eventId)
        index++
      }
      toggleIsUploading(false)
      setIsComplete(true)

      setFiles([])
    } catch (error: any) {
      console.log(error)
      toggleIsUploading(false)
      setIsComplete(true)
      dispatch(onUploadFinished())
      setErrorMessage('ERROR: ' + error?.response?.data?.detail)
    }
    // the addon list refreshes once the server has loaded them
    if (eventIds.length) onAddonInstall?.(eventIds)
  }

  const handleSubmit = () => {
    if (type === 'addon') return handleAddonInstall()
    else return handleInstallerPackage()
  }

  // when dropOnly, auto upload when files has length
  useEffect(() => {
    if (files.length && dropOnly) handleSubmit()
  }, [files])

  let message: ReactNode = ''
  // complete message
  const error = errorMessage || installError
  if (isComplete && !isUploading) {
    if (error) {
      message = (
        <span style={{ color: 'var(--color-hl-error)' }}>
          {typeof error === 'object' ? JSON.stringify(error) : error}
        </span>
      )
    } else if (isInstalling) {
      message = 'Installing...'
    } else {
      message = 'Upload complete!'
    }
  } else {
    if (type === 'addon') {
      message = 'Supports multiple .zip files.'
    } else {
      message = `Supports multiple .json and ${typeLabel}  files.`
    }
  }
  // default message

  if (manager && manageMode && setManageMode) {
    return <AddonManager manager={manager} manageMode={manageMode} setManageMode={setManageMode} />
  }
  return (
    <FileUpload
      files={files}
      setFiles={setFiles}
      accept={type === 'addon' ? ['.zip'] : ['*']}
      allowMultiple
      placeholder={`Drop ${typeLabel} files`}
      isSuccess={isComplete}
      extraHeaderActions={
        !!manager && <Button onClick={() => setManageMode?.(true)} label="Manage uploads" />
      }
      footer={
        !dropOnly && (
          <StyledFooter style={{ display: 'flex', width: '100%' }}>
            {message}
            {isUploading && <StyledProgressBar $progress={progress} />}
            <div>
              {onClose && <Button onClick={onClose} label={isComplete ? 'Close' : 'Cancel'} />}
              <SaveButton
                disabled={isUploading}
                active={files.length > 0}
                label="Upload"
                onClick={handleSubmit}
                saving={isUploading}
              />
            </div>
          </StyledFooter>
        )
      }
      {...props}
    />
  )
}

export default AddonUpload
