export function normalizeErrorMessage(
  error: unknown,
  fallback: string = 'An unknown error occurred'
): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  if (typeof error === 'string') {
    return error.trim() || fallback;
  }

  if (error && typeof error === 'object') {
    const errorRecord = error as Record<string, unknown>;
    for (const key of ['message', 'error', 'reason', 'detail']) {
      const value = errorRecord[key];
      if (typeof value === 'string' && value.trim()) {
        return value;
      }
      if (value && typeof value === 'object') {
        const nestedMessage = normalizeErrorMessage(value, '');
        if (nestedMessage) {
          return nestedMessage;
        }
      }
    }

    try {
      const serialized = JSON.stringify(error);
      if (serialized && serialized !== '{}') {
        return serialized;
      }
    } catch {
      // Fall through to String conversion below.
    }
  }

  if (error !== null && error !== undefined) {
    const stringified = String(error);
    if (stringified && stringified !== '[object Object]') {
      return stringified;
    }
  }

  return fallback;
}
