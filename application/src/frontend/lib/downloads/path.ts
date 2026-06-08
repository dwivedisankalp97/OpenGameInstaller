const WINDOWS_RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

export function sanitizePathSegment(
  segment: string | undefined | null,
  fallback: string = 'download'
): string {
  const fallbackSegment = fallback.trim() || 'download';
  const rawSegment = segment?.trim() || fallbackSegment;
  const pathParts = rawSegment
    .replace(/[/\\]+/g, '/')
    .split('/')
    .filter((part) => part && part !== '.' && part !== '..');

  let safeSegment = pathParts[pathParts.length - 1] ?? fallbackSegment;
  safeSegment = safeSegment
    .replace(/[\0-\x1F<>:"|?*]/g, '_')
    .replace(/[. ]+$/g, '')
    .trim();

  if (!safeSegment || safeSegment === '.' || safeSegment === '..') {
    safeSegment = fallbackSegment;
  }

  if (WINDOWS_RESERVED_NAMES.test(safeSegment)) {
    safeSegment = `_${safeSegment}`;
  }

  return safeSegment.slice(0, 255) || fallbackSegment;
}
