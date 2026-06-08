import { BaseService } from '@/frontend/lib/downloads/services/BaseService';
import type { SearchResultWithAddon } from '@/frontend/lib/tasks/runner';
import { currentDownloads } from '@/frontend/store';
import { getDownloadPath } from '@/frontend/lib/core/fs';
import { listenUntilDownloadReady } from '@/frontend/lib/downloads/events';
import { sanitizePathSegment } from '@/frontend/lib/downloads/path';

/**
 * Handles simple direct file downloads (single or multi-part).
 */
export class DirectService extends BaseService {
  readonly types = ['direct'];

  async startDownload(
    result: SearchResultWithAddon,
    appID: number,
    event: MouseEvent | null,
    htmlButton?: HTMLButtonElement
  ): Promise<void> {
    if (result.downloadType !== 'direct') return;
    const button = htmlButton ?? event?.currentTarget ?? null;
    if (button === null || !(button instanceof HTMLButtonElement)) return;

    if (!result.files || result.files.length === 0) {
      throw new Error('Addon did not provide files for the direct download.');
    }

    const sanitizedName = sanitizePathSegment(result.name);
    const collectedFiles = result.files.map((file) => {
      const sanitizedFileName = sanitizePathSegment(file.name);
      return {
        path: getDownloadPath() + '/' + sanitizedName + '/' + sanitizedFileName,
        link: file.downloadURL,
        // remove proxy
        headers: JSON.parse(JSON.stringify(file.headers || {})),
      };
    });

    const { flush } = listenUntilDownloadReady();

    button.textContent = 'Downloading...';
    button.disabled = true;

    try {
      const id = await window.electronAPI.ddl.download(collectedFiles);
      const updatedState = flush();
      currentDownloads.update((downloads) => {
        return [
          ...downloads,
          {
            ...result,
            id,
            status: updatedState[id]?.error ? 'error' : 'downloading',
            downloadPath: getDownloadPath() + '/' + sanitizedName + '/',
            downloadSpeed: 0,
            progress: 0,
            appID,
            downloadSize: 0,
            queuePosition: updatedState[id]?.queuePosition,
            error: updatedState[id]?.error,
          },
        ];
      });
      console.log('updatedState', updatedState);
    } catch (err) {
      console.error('Direct download error:', err);
      throw err;
    }
  }
}
