export interface CustomTrackRecord {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  addedAt: number;
  blob: Blob;
}

export interface CustomTrackMeta {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  addedAt: number;
}

const DB_NAME = 'phonk_runner_custom_music_v1';
const STORE_NAME = 'tracks';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open custom music DB'));
  });
}

function cleanTrackTitle(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^/.]+$/, '');
  const spaced = withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return spaced.length > 0 ? spaced.slice(0, 60) : 'Custom Track';
}

export async function saveCustomTrack(file: File): Promise<CustomTrackRecord> {
  const db = await openDb();
  const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const record: CustomTrackRecord = {
    id,
    name: cleanTrackTitle(file.name),
    size: file.size,
    mimeType: file.type || 'audio/mpeg',
    addedAt: Date.now(),
    blob: file,
  };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save track'));
  });
  db.close();
  return record;
}

export async function listCustomTracksWithBlobs(): Promise<CustomTrackRecord[]> {
  const db = await openDb();
  const rows = await new Promise<CustomTrackRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve((req.result as CustomTrackRecord[]) ?? []);
    req.onerror = () => reject(req.error ?? new Error('Failed to read custom tracks'));
  });
  db.close();
  return rows.sort((a, b) => b.addedAt - a.addedAt);
}

export async function deleteCustomTrack(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete track'));
  });
  db.close();
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
