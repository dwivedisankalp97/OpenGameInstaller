import { existsSync } from 'fs';
import { join } from 'path';
import { __dirname } from '@/electron/manager/manager.paths.js';

const LOCAL_ADDON_PREFIX = 'local:';

function trimTrailingSeparators(value: string): string {
  return value.replace(/[\\/]+$/, '');
}

export function isLocalAddonSource(addonSource: string): boolean {
  return addonSource.trim().startsWith(LOCAL_ADDON_PREFIX);
}

export function getAddonInstallName(addonSource: string): string {
  const source = addonSource.trim();
  const pathSource = isLocalAddonSource(source)
    ? source.slice(LOCAL_ADDON_PREFIX.length).trim()
    : source.split(/[?#]/, 1)[0];

  const cleanPathSource = trimTrailingSeparators(pathSource);
  const installName = cleanPathSource.split(/[/\\]/).pop()?.trim();

  return installName?.replace(/\.git$/i, '') || 'unknown-addon';
}

export function resolveAddonPath(addonSource: string): string {
  const source = addonSource.trim();

  if (isLocalAddonSource(source)) {
    return trimTrailingSeparators(
      source.slice(LOCAL_ADDON_PREFIX.length).trim()
    );
  }

  const addonRoot = join(__dirname, 'addons');
  const normalizedPath = join(addonRoot, getAddonInstallName(source));
  const legacyInstallName = trimTrailingSeparators(source.split(/[?#]/, 1)[0])
    .split(/[/\\]/)
    .pop()
    ?.trim();
  const legacyPath = legacyInstallName
    ? join(addonRoot, legacyInstallName)
    : undefined;

  if (
    legacyPath &&
    legacyPath !== normalizedPath &&
    existsSync(legacyPath) &&
    !existsSync(normalizedPath)
  ) {
    return legacyPath;
  }

  return normalizedPath;
}
