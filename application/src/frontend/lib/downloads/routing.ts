export type TorrentDownloadType = 'torrent' | 'magnet';

export type TorrentClient =
  | 'webtorrent'
  | 'qbittorrent'
  | 'real-debrid'
  | 'all-debrid'
  | 'torbox'
  | 'premiumize'
  | 'disable';

export type DownloadHandler =
  | TorrentDownloadType
  | `${'real-debrid' | 'all-debrid' | 'torbox' | 'premiumize'}-${TorrentDownloadType}`;

const DEBRID_CLIENTS = new Set<TorrentClient>([
  'real-debrid',
  'all-debrid',
  'torbox',
  'premiumize',
]);

export function resolveTorrentDownloadHandler(
  downloadType: TorrentDownloadType,
  torrentClient: TorrentClient
): DownloadHandler | null {
  if (torrentClient === 'disable') return null;
  if (DEBRID_CLIENTS.has(torrentClient)) {
    return `${torrentClient}-${downloadType}` as DownloadHandler;
  }
  return downloadType;
}
