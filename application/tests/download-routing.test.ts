import { describe, expect, test } from 'bun:test';
import { resolveTorrentDownloadHandler } from '../src/frontend/lib/downloads/routing';

describe('resolveTorrentDownloadHandler', () => {
  test.each([
    ['webtorrent', 'torrent', 'torrent'],
    ['webtorrent', 'magnet', 'magnet'],
    ['qbittorrent', 'torrent', 'torrent'],
    ['qbittorrent', 'magnet', 'magnet'],
  ] as const)(
    'keeps explicit %s routing local for %s downloads',
    (torrentClient, downloadType, expectedHandler) => {
      expect(resolveTorrentDownloadHandler(downloadType, torrentClient)).toBe(
        expectedHandler
      );
    }
  );

  test.each([
    ['real-debrid', 'torrent', 'real-debrid-torrent'],
    ['real-debrid', 'magnet', 'real-debrid-magnet'],
    ['all-debrid', 'torrent', 'all-debrid-torrent'],
    ['all-debrid', 'magnet', 'all-debrid-magnet'],
    ['torbox', 'torrent', 'torbox-torrent'],
    ['torbox', 'magnet', 'torbox-magnet'],
    ['premiumize', 'torrent', 'premiumize-torrent'],
    ['premiumize', 'magnet', 'premiumize-magnet'],
  ] as const)(
    'routes selected %s %s downloads through debrid',
    (torrentClient, downloadType, expectedHandler) => {
      expect(resolveTorrentDownloadHandler(downloadType, torrentClient)).toBe(
        expectedHandler
      );
    }
  );

  test('returns null when torrenting is disabled', () => {
    expect(resolveTorrentDownloadHandler('torrent', 'disable')).toBeNull();
    expect(resolveTorrentDownloadHandler('magnet', 'disable')).toBeNull();
  });
});
