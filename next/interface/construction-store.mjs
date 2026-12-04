// Construction timber private preview storage. Its own database and slot: never the standard campaign, charter,
// relay, or rival-economy namespaces. Compare-and-swap on one saved text value, and tagged backups refused by name.
export const PREVIEW_DATABASE = 'aeon-rival-information-campaign-v2';
export const PREVIEW_SLOT = 'rival-information-campaign-v2';
export const BACKUP_TAG = 'AEON-RIVAL-INFORMATION-CAMPAIGN-BACKUP-V2\n';
export const MAX_PREVIEW_BYTES = 16 * 1024 * 1024;

export function openConstructionStore(factory, scope) {
  if (typeof scope !== 'string' || !/^\/(?:[^/?#]+\/)*$/.test(scope) || scope.includes('\\') ||
      scope.split('/').some(part => part === '.' || part === '..')) {
    return Promise.reject(new Error('Invalid preview namespace.'));
  }
  const name = PREVIEW_DATABASE + ':' + encodeURIComponent(scope);
  return new Promise((resolve, reject) => {
    const request = factory.open(name, 1);
    let rejectedForBlock = false;
    request.onupgradeneeded = () => request.result.createObjectStore('saves');
    request.onsuccess = () => {
      // IndexedDB may complete after the blocking tab closes. This caller has already been told to reopen.
      if (rejectedForBlock) request.result.close();
      else resolve(makeStore(request.result));
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      rejectedForBlock = true;
      reject(new Error('Close another open version to use the preview.'));
    };
  });
}

function makeStore(db) {
  db.onversionchange = () => db.close();
  // One transaction: read the slot, compare with the expected value, and write only if they match.
  const access = (write, expected, text) => new Promise((resolve, reject) => {
    const transaction = db.transaction('saves', write ? 'readwrite' : 'readonly');
    const store = transaction.objectStore('saves');
    const request = store.get(PREVIEW_SLOT);
    let result, failure;
    request.onsuccess = () => {
      const raw = request.result ?? null;
      if (write) {
        if (raw !== expected) {
          failure = new Error('The preview changed in another tab. Reopen it before saving.');
          transaction.abort();
          return;
        }
        store.put(text, PREVIEW_SLOT);
      }
      result = write ? text : raw;
    };
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('Storage transaction aborted.'));
  });
  return Object.freeze({
    read: () => access(false),
    save(expected, text) {
      if ((expected !== null && typeof expected !== 'string') || typeof text !== 'string' || !text ||
          text.length > MAX_PREVIEW_BYTES) {
        return Promise.reject(new Error('Invalid preview save.'));
      }
      return access(true, expected, text);
    },
  });
}

export function encodeBackup(bytes) {
  if (typeof bytes !== 'string' || !bytes) throw new Error('Nothing to back up.');
  return BACKUP_TAG + bytes;
}
export function decodeBackup(text) {
  if (typeof text !== 'string' || text.length > MAX_PREVIEW_BYTES) throw new Error('Not a preview backup.');
  if (!text.startsWith(BACKUP_TAG)) {
    throw new Error('This preview only imports AEON Rival Information backups. Open the version that exported this file. No save was changed.');
  }
  return text.slice(BACKUP_TAG.length);
}
