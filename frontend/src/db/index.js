import Dexie from 'dexie';

export const db = new Dexie('AgarwoodDB');

// Define database schema
db.version(1).stores({
  sites: 'plotCode, location',
  trees: 'id++, plotCode, idMarker, [plotCode+idMarker]',
  syncQueue: 'id++, type, timestamp, syncStatus',
  activityLog: 'id++, type, timestamp, syncStatus'
});

// Helper functions for Sites
export async function getLocalSites() {
  return await db.sites.toArray();
}

export async function saveLocalSites(sites) {
  await db.sites.clear();
  await db.sites.bulkPut(sites);
}

// Helper functions for Trees
export async function getLocalTrees(plotCode) {
  if (!plotCode) return await db.trees.toArray();
  return await db.trees.where('plotCode').equals(plotCode).toArray();
}

export async function saveLocalTrees(plotCode, trees) {
  // Clear existing trees for this site first to avoid stale cache
  const existing = await db.trees.where('plotCode').equals(plotCode).toArray();
  const ids = existing.map(t => t.id);
  if (ids.length > 0) {
    await db.trees.bulkDelete(ids);
  }
  // Put new trees
  const treesWithPlot = trees.map(t => ({ ...t, plotCode }));
  await db.trees.bulkPut(treesWithPlot);
}

// Helper functions for Sync Queue
export async function addToSyncQueue(type, payload) {
  const item = {
    type,
    payload,
    timestamp: Date.now(),
    syncStatus: 'pending',
    errorMessage: ''
  };
  const id = await db.syncQueue.add(item);
  return id;
}

export async function getSyncQueue() {
  return await db.syncQueue.orderBy('timestamp').toArray();
}

export async function deleteFromSyncQueue(id) {
  await db.syncQueue.delete(id);
}

export async function updateSyncQueueStatus(id, status, errorMsg = '') {
  await db.syncQueue.update(id, {
    syncStatus: status,
    errorMessage: errorMsg
  });
}

// Helper functions for Activity Log (local history)
export async function addToActivityLog(type, payload, syncStatus = 'synced') {
  await db.activityLog.add({
    type,
    payload,
    timestamp: Date.now(),
    syncStatus
  });
}

export async function getActivityLog() {
  return await db.activityLog.orderBy('timestamp').reverse().toArray();
}
