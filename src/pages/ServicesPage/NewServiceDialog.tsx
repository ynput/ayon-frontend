import { useState, useMemo, useEffect, type ChangeEvent } from 'react'
import { toast } from 'react-toastify'
import compareBuild from 'semver/functions/compare-build'
import { Dialog, Dropdown, InputSwitch } from '@ynput/ayon-react-components'
import type { AddonListItem, ServiceConfigModel, ServiceModel } from '@shared/api'
import { getDialogKeyDown } from '@shared/util'
import {
  FormLayout,
  FormRow,
  Divider,
  Spacer,
  InputText,
  InputTextarea,
  SaveButton,
  Button,
  Toolbar,
} from '@ynput/ayon-react-components'
import VariantSelector from '@containers/AddonSettings/VariantSelector'
import { useSpawnServiceMutation, usePatchServiceMutation } from '@queries/services/updateServices'
import { useGetServiceAddonsQuery, useListHostsQuery } from '@queries/services/getServices'
import { confirmDialog } from '@shared/components/ConfirmDialog'

// Function to validate bucket name
const validateServiceName = (name: string) => {
  // Check length
  if (name.length < 3 || name.length > 63) {
    return 'Bucket name must be between 3 and 63 characters long'
  }

  // Check for valid characters (lowercase letters, numbers, dots, hyphens)
  if (!/^[a-z0-9.-]+$/.test(name)) {
    return 'Bucket name can only contain lowercase letters, numbers, dots, and hyphens'
  }

  // Check beginning and end
  if (!/^[a-z0-9].*[a-z0-9]$/.test(name)) {
    return 'Bucket name must begin and end with a letter or number'
  }

  // Check for adjacent periods
  if (/\.\./.test(name)) {
    return 'Bucket name must not contain two adjacent periods'
  }

  // Check if formatted as IP address
  if (/^\d+\.\d+\.\d+\.\d+$/.test(name)) {
    return 'Bucket name must not be formatted as an IP address'
  }

  return null // null means valid
}

// Function to sanitize bucket name during typing
const sanitizeServiceName = (name: string) => {
  if (!name) return ''

  // Convert to lowercase
  let sanitized = name.toLowerCase()

  // Remove invalid characters
  sanitized = sanitized.replace(/[^a-z0-9.-]/g, '')

  // Remove consecutive dots
  sanitized = sanitized.replace(/\.{2,}/g, '.')

  return sanitized
}

// The settings variant goes to services in two variables: ayon_api reads
// AYON_DEFAULT_SETTINGS_VARIANT, the AYON launcher uses staging only with AYON_USE_STAGING=1
const VARIANT_ENV_KEY = 'AYON_DEFAULT_SETTINGS_VARIANT'
const STAGING_ENV_KEY = 'AYON_USE_STAGING'

// Environment variables and ports defined in addon package.py
// (docker-compose style: environment as a dict or a list of KEY=VALUE)
const getServiceDefaults = (serviceDef?: { environment?: unknown; ports?: unknown }) => {
  const { environment, ports } = serviceDef || {}

  let envLines: string[] = []
  if (Array.isArray(environment)) {
    envLines = environment.map((item) => String(item))
  } else if (environment && typeof environment === 'object') {
    envLines = Object.entries(environment).map(([key, value]) => `${key}=${value ?? ''}`)
  }

  return {
    envVars: envLines.join('\n'),
    ports: Array.isArray(ports) ? ports.map((p) => String(p)).join('\n') : '',
  }
}

interface ServiceDialogProps {
  onHide: () => void
  // the service to edit, a new one is spawned without it
  editService?: ServiceModel | null
}

const ServiceDialog = ({ onHide, editService = null }: ServiceDialogProps) => {
  const isEditMode = !!editService
  const [serviceName, setServiceName] = useState('')
  const [selectedAddon, setSelectedAddon] = useState<AddonListItem | null>(null)
  const [selectedVersion, setSelectedVersion] = useState<string | null>(null)
  const [selectedService, setSelectedService] = useState<string | null>(null)
  const [selectedHost, setSelectedHost] = useState<string | null>(null)
  // from the service being edited, once: the effect below runs again while addons load
  const [settingsVariant, setSettingsVariant] = useState<string>(() => {
    const env = editService?.data?.env || {}
    return env[STAGING_ENV_KEY] === '1' ? 'staging' : env[VARIANT_ENV_KEY] || 'production'
  })
  const [storages, setStorages] = useState('')
  const [ports, setPorts] = useState('')
  const [envVars, setEnvVars] = useState('')

  const { data: addonData = [] } = useGetServiceAddonsQuery({})
  const { data: hostsData } = useListHostsQuery()
  const { hosts = [] } = hostsData || {}

  const [useRegistryAuth, setUseRegistryAuth] = useState(false)
  const [registryUsername, setRegistryUsername] = useState('')
  const [registryPassword, setRegistryPassword] = useState('')

  // Initialize form with existing service data when in edit mode
  useEffect(() => {
    if (editService) {
      setServiceName(editService.name)
      setSelectedHost(editService.hostname)

      // Find the addon object that matches the editService.addonName
      const addon = addonData.find((ad) => ad.name === editService.addonName)
      if (addon) {
        setSelectedAddon(addon)
        setSelectedVersion(editService.addonVersion)
        setSelectedService(editService.service)
      }

      // Set storages if available
      const volumes = editService.data?.volumes
      if (volumes && volumes.length) {
        setStorages(volumes.join('\n'))
      }

      // Set ports if available
      const ports = editService.data?.ports
      if (ports && ports.length) {
        setPorts(ports.join('\n'))
      }

      // Set envVars if available
      const envVars = editService.data?.env
      if (envVars && Object.keys(envVars).length) {
        setEnvVars(
          Object.entries(envVars)
            .map(([key, value]) => `${key}=${value}`)
            .join('\n'),
        )
      }

      const auth = editService.data?.registryAuth
      if (auth) {
        setUseRegistryAuth(true)
        setRegistryUsername(auth.username || '')
        setRegistryPassword(auth.password || '')
      }
    }
  }, [isEditMode, editService, addonData])

  // Handle service name change with validation
  const handleServiceNameChange = (e: ChangeEvent<HTMLInputElement>) => {
    const rawValue = e.target.value
    const sanitized = sanitizeServiceName(rawValue)
    setServiceName(sanitized)
  }

  const hostOptions = useMemo(() => {
    return hosts.map((h) => {
      return { value: h.name, label: h.name }
    })
  }, [hosts])

  const addonOptions = useMemo(() => {
    return addonData.map((ad) => {
      return { value: ad, label: ad.title }
    })
  }, [addonData])

  const versionOptions = useMemo(() => {
    if (!selectedAddon) return []
    return Object.keys(selectedAddon.versions)
      .filter((v) => Object.keys(selectedAddon.versions[v].services || []).length)
      .sort((a, b) => -1 * compareBuild(a, b))
      .map((v) => {
        return { value: v, label: `${selectedAddon.title} ${v}` }
      })
  }, [selectedAddon?.name])

  const serviceOptions = useMemo(() => {
    if (!selectedVersion) return []
    const services = selectedAddon?.versions[selectedVersion]?.services || {}
    return Object.keys(services).map((v) => {
      return { value: v, label: v }
    })
  }, [selectedVersion, selectedAddon?.name])

  const [spawnService, { isLoading: isCreating }] = useSpawnServiceMutation()
  const [patchService, { isLoading: isUpdating }] = usePatchServiceMutation()

  const isLoading = isCreating || isUpdating

  const submit = async () => {
    // Validate bucket name before submitting
    const error = validateServiceName(serviceName)
    if (error && !isEditMode) {
      toast.error(`Invalid service name: ${error}`)
      return
    }

    const env: Record<string, string> = {}
    const serviceConfig: ServiceConfigModel = {
      volumes: [],
      ports: [],
      memLimit: null,
      user: null,
      env,
    }
    if (storages) {
      serviceConfig.volumes = storages.split('\n').map((s) => s.trim())
    }

    if (ports) {
      serviceConfig.ports = ports.split('\n').map((s) => s.trim())
    }

    if (envVars) {
      for (const line of envVars.split('\n')) {
        const separatorIndex = line.indexOf('=')
        if (separatorIndex === -1) continue
        const key = line.slice(0, separatorIndex).trim()
        const value = line.slice(separatorIndex + 1).trim()
        if (key) env[key] = value
      }
    }

    // after parsing env vars so the selected variant replaces the one in them
    delete env[VARIANT_ENV_KEY]
    delete env[STAGING_ENV_KEY]
    if (settingsVariant !== 'production') {
      env[VARIANT_ENV_KEY] = settingsVariant
    }
    if (settingsVariant === 'staging') {
      env[STAGING_ENV_KEY] = '1'
    }

    serviceConfig.registryAuth = useRegistryAuth
      ? { username: registryUsername, password: registryPassword }
      : null

    try {
      if (editService) {
        // Update existing service
        await patchService({
          serviceName: editService.name,
          patchServiceRequestModel: {
            hostname: selectedHost,
            ...serviceConfig,
          },
        }).unwrap()

        // hide dialog
        onHide()

        // If service was previously running, ask if user wants to start it again
        if (editService.shouldRun === false) {
          confirmDialog({
            message: 'Do you want to start the service now?',
            header: 'Start service',
            acceptLabel: 'Yes, start service',
            rejectLabel: 'No, keep stopped',
            accept: async () => {
              try {
                await patchService({
                  serviceName: editService.name,
                  patchServiceRequestModel: { shouldRun: true },
                }).unwrap()
                toast.success('Service started')
              } catch (error: any) {
                toast.error(`Unable to start service: ${error.data?.detail || error.message}`)
              }
            },
            reject: () => {
              // Do nothing, service remains stopped
            },
          })
        } else {
          toast.success(`Service updated`)
          onHide()
        }
      } else if (selectedAddon && selectedVersion && selectedService && selectedHost) {
        // Create new service
        const serviceData = {
          addonName: selectedAddon.name,
          addonVersion: selectedVersion,
          service: selectedService,
          hostname: selectedHost,
          config: serviceConfig,
        }
        await spawnService({ name: serviceName, spawnServiceRequestModel: serviceData }).unwrap()
        toast.success(`Service spawned`)
        onHide()
      }
    } catch (error: any) {
      console.log(error)
      toast.error(`Unable to ${isEditMode ? 'update' : 'spawn'} service: ${error.data?.detail}`)
    }
  }

  const registryAuthValid =
    !useRegistryAuth || (registryUsername?.length > 0 && registryPassword?.length > 0)

  const canSubmit =
    !!(isEditMode
      ? selectedHost
      : selectedAddon?.name &&
        selectedVersion &&
        selectedService &&
        selectedHost &&
        serviceName?.length) && registryAuthValid

  const footer = (
    <Toolbar>
      <Spacer />
      <Button label="Cancel" onClick={onHide} variant="text" />
      <SaveButton
        label={isEditMode ? 'Update' : 'Spawn'}
        active={canSubmit}
        saving={isLoading}
        onClick={submit}
      />
    </Toolbar>
  )

  return (
    <Dialog
      isOpen={true}
      header={isEditMode ? 'Edit service' : 'Spawn a new service'}
      onClose={onHide}
      onKeyDown={getDialogKeyDown(submit, { onClose: onHide, disabled: !canSubmit || isLoading })}
      footer={footer}
      style={{ width: 550, maxHeight: '80vh', zIndex: 999 }}
      size="lg"
    >
      <FormLayout>
        <FormRow label="Host">
          <Dropdown
            options={hostOptions}
            value={[selectedHost] as string[]}
            onChange={(e) => setSelectedHost(e[0])}
            placeholder="Select a host..."
          />
        </FormRow>

        {!isEditMode && (
          <>
            <FormRow label="Addon name">
              <Dropdown
                options={addonOptions}
                // the options' values are the addons, which the Dropdown's types do not know of
                value={[selectedAddon] as unknown as string[]}
                onChange={(e) => {
                  setSelectedAddon(e[0] as unknown as AddonListItem)
                  setSelectedVersion(null)
                  setSelectedService(null)
                  setServiceName('')
                }}
                placeholder="Select an addon..."
              />
            </FormRow>

            <FormRow label="Addon version">
              <Dropdown
                options={versionOptions}
                value={[selectedVersion] as string[]}
                onChange={(e) => setSelectedVersion(e[0])}
                placeholder="Select a version..."
              />
            </FormRow>

            <FormRow label="Service">
              <Dropdown
                options={serviceOptions}
                value={[selectedService] as string[]}
                onChange={(e) => {
                  setSelectedService(e[0])
                  setServiceName(sanitizeServiceName(e[0]))
                  // pre-fill environment and ports defined in addon package.py
                  const serviceDef =
                    selectedVersion && selectedAddon?.versions[selectedVersion]?.services?.[e[0]]
                  const defaults = getServiceDefaults(serviceDef)
                  setPorts(defaults.ports)
                  setEnvVars(defaults.envVars)
                }}
                disabled={!selectedVersion}
                placeholder="Select a service..."
              />
            </FormRow>

            <FormRow label="Service name">
              <InputText value={serviceName} onChange={handleServiceNameChange} />
            </FormRow>
          </>
        )}

        {isEditMode && (
          <FormRow label="Service name">
            <InputText value={serviceName} disabled />
          </FormRow>
        )}
      </FormLayout>

      <Divider>Advanced settings</Divider>

      <FormLayout>
        <FormRow label="Settings variant">
          <VariantSelector variant={settingsVariant} setVariant={setSettingsVariant} />
        </FormRow>

        <FormRow label="Storages">
          <InputTextarea
            value={storages}
            style={{ minHeight: 80 }}
            onChange={(e) => setStorages(e.target.value)}
            placeholder="/local/path:/container/path"
          />
        </FormRow>

        <FormRow label="Ports">
          <InputTextarea
            value={ports}
            style={{ minHeight: 40 }}
            onChange={(e) => setPorts(e.target.value)}
            placeholder="8080:8080"
          />
          Add multiple ports by adding them on a new line.
        </FormRow>
        <FormRow label="Environment">
          <InputTextarea
            value={envVars}
            style={{ minHeight: 40 }}
            onChange={(e) => setEnvVars(e.target.value)}
            placeholder="LOGLEVEL=INFO"
          />
          Add multiple environment variables by adding them on a new line.
        </FormRow>
      </FormLayout>

      <Divider>Registry settings</Divider>
      <FormLayout>
        <FormRow label="Registry login">
          <InputSwitch
            checked={useRegistryAuth}
            onChange={() => setUseRegistryAuth(!useRegistryAuth)}
          />
        </FormRow>

        {useRegistryAuth && (
          <>
            <FormRow label="Registry username">
              <InputText
                value={registryUsername}
                onChange={(e) => setRegistryUsername(e.target.value)}
              />
            </FormRow>
            <FormRow label="Registry password">
              <InputText
                value={registryPassword}
                onChange={(e) => setRegistryPassword(e.target.value)}
                type="password"
              />
            </FormRow>
          </>
        )}
      </FormLayout>
    </Dialog>
  )
}

export default ServiceDialog
