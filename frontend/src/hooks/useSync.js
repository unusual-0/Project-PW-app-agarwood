import { useState, useEffect, useCallback } from 'react';
import { db, getSyncQueue, deleteFromSyncQueue, updateSyncQueueStatus, addToActivityLog } from '../db';
import { apiClient } from '../api/client';
import { useOnlineStatus } from './useOnlineStatus';

export function useSync() {
  const isOnline = useOnlineStatus();
  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);

  // Update pending queue count
  const updatePendingCount = useCallback(async () => {
    try {
      const count = await db.syncQueue.where('syncStatus').equals('pending').count();
      const failedCount = await db.syncQueue.where('syncStatus').equals('failed').count();
      setPendingCount(count + failedCount);
    } catch (err) {
      console.error('Failed to count sync queue:', err);
    }
  }, []);

  // Run the sync process
  const syncAll = useCallback(async () => {
    if (isSyncing || !isOnline) return;
    setIsSyncing(true);

    try {
      const queue = await getSyncQueue();
      
      for (const item of queue) {
        // Only process items that are pending or failed (retry)
        if (item.syncStatus !== 'pending' && item.syncStatus !== 'failed') continue;

        try {
          // Set status to syncing (in progress)
          await updateSyncQueueStatus(item.id, 'syncing');

          if (item.type === 'visit') {
            await apiClient.syncVisit(item.payload);
          } else if (item.type === 'expense') {
            await apiClient.syncExpense(item.payload);
          }

          // On success, move to activity log and remove from queue
          await addToActivityLog(item.type, item.payload, 'synced');
          await deleteFromSyncQueue(item.id);
        } catch (err) {
          console.error(`Failed syncing queue item ${item.id}:`, err);
          await updateSyncQueueStatus(item.id, 'failed', err.message || 'Network sync failed');
          // Continue with next items in queue in case this is a validation failure, not network loss
        }
      }
    } catch (err) {
      console.error('Sync queue processor error:', err);
    } finally {
      setIsSyncing(false);
      updatePendingCount();
    }
  }, [isSyncing, isOnline, updatePendingCount]);

  // Sync automatically when online status turns true
  useEffect(() => {
    if (isOnline) {
      syncAll();
    }
  }, [isOnline]);

  // Periodically update the pending count
  useEffect(() => {
    updatePendingCount();
    const interval = setInterval(updatePendingCount, 3000);
    return () => clearInterval(interval);
  }, [updatePendingCount]);

  return {
    isOnline,
    isSyncing,
    pendingCount,
    syncAll
  };
}
