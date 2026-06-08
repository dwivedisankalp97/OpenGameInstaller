import type {
  ConfigurationFile,
  ConfigurationOptionWire,
} from '@ogi-sdk/connect';
import {
  isBooleanOption,
  isNumberOption,
  isStringOption,
} from 'ogi-addon/config';
import {
  addonServer,
  queryConnectedAddons,
  type AddonInfo,
} from '@/frontend/lib/core/ipc';

export interface ConfigTemplateAndInfo extends AddonInfo {
  configTemplate: ConfigurationFile;
}

export function validateAddonId(id: string): string | null {
  if (!/^[A-Za-z0-9_-]+$/.test(id)) {
    console.error(`Invalid addon id "${id}": rejected for path safety`);
    return null;
  }
  return id;
}

function addonConfigPath(addonId: string): string {
  return `./config/${addonId}.json`;
}

function defaultConfigValue(
  option: ConfigurationOptionWire
): number | boolean | string | undefined {
  if (isBooleanOption(option)) {
    return typeof option.defaultValue === 'boolean'
      ? option.defaultValue
      : false;
  }
  if (isNumberOption(option)) {
    return typeof option.defaultValue === 'number'
      ? option.defaultValue
      : (option.min ?? 0);
  }
  if (isStringOption(option)) {
    if (typeof option.defaultValue === 'string') {
      return option.defaultValue;
    }
    if ((option.allowedValues?.length ?? 0) > 0) {
      return option.allowedValues![0];
    }
    return '';
  }
  return undefined;
}

function buildDefaultConfig(
  configTemplate: ConfigurationFile
): Record<string, number | boolean | string> {
  const config: Record<string, number | boolean | string> = {};
  for (const key in configTemplate) {
    const value = defaultConfigValue(configTemplate[key]);
    if (value !== undefined) {
      config[key] = value;
    }
  }
  return config;
}

export function getConfigClientOption<T>(id: string): T | null {
  const safeId = validateAddonId(id);
  if (!safeId) return null;
  if (!window.electronAPI.fs.exists('./config/option/' + safeId + '.json'))
    return null;
  const config = window.electronAPI.fs.read(
    './config/option/' + safeId + '.json'
  );
  return JSON.parse(config) as T;
}

const LOCAL_ADDON_PREFIX = 'local:';

function trimTrailingSeparators(value: string): string {
  return value.replace(/[\\/]+$/, '');
}

function configuredAddonId(addon: string): string {
  const source = addon.trim();
  const pathSource = source.startsWith(LOCAL_ADDON_PREFIX)
    ? source.slice(LOCAL_ADDON_PREFIX.length).trim()
    : source.split(/[?#]/, 1)[0];
  const addonId =
    trimTrailingSeparators(pathSource).split(/[/\\]/).filter(Boolean).pop() ??
    source;

  return addonId.replace(/\.git$/i, '');
}

function configuredAddonIds(): string[] {
  return (
    getConfigClientOption<{ addons?: string[] }>('general')?.addons?.filter(
      (addonId): addonId is string => typeof addonId === 'string'
    ) ?? []
  ).map(configuredAddonId);
}

function hasAddonEventMetadata(addons: ConfigTemplateAndInfo[]): boolean {
  return addons.some(
    (addon) =>
      addon.eventsAvailable !== undefined && addon.eventsAvailable.length > 0
  );
}

function warnMissingConfiguredAddons(
  expectedAddonIds: string[],
  addons: ConfigTemplateAndInfo[]
) {
  if (expectedAddonIds.length === 0) return;

  const connectedAddonIds = new Set(addons.map((addon) => addon.id));
  const missingAddonIds = expectedAddonIds.filter(
    (addonId) => !connectedAddonIds.has(addonId)
  );

  if (missingAddonIds.length > 0) {
    console.warn(
      `Configured addon(s) not connected: ${missingAddonIds.join(', ')}`
    );
  }
}

async function waitForAddonEventAvailability(
  fallbackAddons: ConfigTemplateAndInfo[],
  maxWaitMs = 3_000,
  pollMs = 100
): Promise<ConfigTemplateAndInfo[]> {
  const deadline = Date.now() + maxWaitMs;
  let latestAddons = fallbackAddons;

  while (Date.now() < deadline) {
    latestAddons = await queryConnectedAddons<ConfigTemplateAndInfo>();

    if (hasAddonEventMetadata(latestAddons)) {
      return latestAddons;
    }

    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }

  return latestAddons;
}

async function waitForConfiguredAddons(
  maxWaitMs = 15_000,
  pollMs = 100
): Promise<ConfigTemplateAndInfo[]> {
  const expectedAddonIds = configuredAddonIds();
  const expectedAddonCount = expectedAddonIds.length;
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    const addons = await queryConnectedAddons<ConfigTemplateAndInfo>();
    if (addons.length === 0) {
      if (expectedAddonCount === 0) return addons;
    } else if (addons.every((addon) => addon.configTemplate !== undefined)) {
      warnMissingConfiguredAddons(expectedAddonIds, addons);
      return addons;
    }
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }
  const addons = await queryConnectedAddons<ConfigTemplateAndInfo>();
  warnMissingConfiguredAddons(expectedAddonIds, addons);
  return addons;
}

export async function fetchAddonsWithConfigure() {
  const addons = await waitForConfiguredAddons();

  await Promise.all(
    addons.map(async (addon) => {
      const safeId = validateAddonId(addon.id);
      if (!safeId) return;

      const configPath = addonConfigPath(safeId);
      let config: Record<string, number | boolean | string>;

      if (!addon.configTemplate) {
        console.warn(
          `Skipping config update for ${safeId}: configure template not ready`
        );
        return;
      }

      if (!window.electronAPI.fs.exists(configPath)) {
        config = buildDefaultConfig(addon.configTemplate);
        window.electronAPI.fs.write(
          configPath,
          JSON.stringify(config, null, 2)
        );
      } else {
        try {
          config = JSON.parse(window.electronAPI.fs.read(configPath));
        } catch (e) {
          console.error(
            `Failed to parse config for ${safeId}, regenerating defaults:`,
            e
          );
          config = buildDefaultConfig(addon.configTemplate);
          window.electronAPI.fs.write(
            configPath,
            JSON.stringify(config, null, 2)
          );
        }
      }

      console.log('Posting stored config for addon', safeId, config);
      await addonServer.addon(safeId).configUpdate(config as any);
    })
  );

  return waitForAddonEventAvailability(addons);
}
