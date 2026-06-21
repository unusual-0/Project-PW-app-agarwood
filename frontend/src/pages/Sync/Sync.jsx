import React, { useState, useEffect } from 'react';
import { db, deleteFromSyncQueue, getActivityLog } from '../../db';
import { useSync } from '../../hooks/useSync';
import { useToast } from '../../Components/Toast';

export default function Sync() {
  const { isOnline, pendingCount, syncAll, isSyncing } = useSync();
  const { showToast } = useToast();
  const [queueItems, setQueueItems] = useState([]);
  const [historyItems, setHistoryItems] = useState([]);

  const loadSyncData = async () => {
    try {
      const queue = await db.syncQueue.toArray();
      queue.sort((a, b) => b.timestamp - a.timestamp);
      setQueueItems(queue);

      const history = await getActivityLog();
      setHistoryItems(history.slice(0, 15)); // Show last 15 history items
    } catch (err) {
      console.error('Failed to load sync items:', err);
    }
  };

  useEffect(() => {
    loadSyncData();
    const interval = setInterval(loadSyncData, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleSyncNow = async () => {
    if (!isOnline) {
      showToast('Cannot sync while offline', 'error');
      return;
    }
    showToast('Starting sync process...', 'info');
    await syncAll();
    showToast('Sync process completed!', 'success');
    loadSyncData();
  };

  const handleDeleteQueueItem = async (id, e) => {
    e.stopPropagation();
    if (window.confirm('Delete this pending log from the offline queue?')) {
      try {
        await deleteFromSyncQueue(id);
        showToast('Pending entry deleted from queue', 'info');
        loadSyncData();
      } catch (err) {
        showToast('Failed to delete queue item', 'error');
      }
    }
  };

  const getLogDetails = (item) => {
    if (item.type === 'visit') {
      const entryCount = item.payload.entries?.length || 0;
      return `Site: ${item.payload.plotCode} | Date: ${item.payload.visitDate} | ${entryCount} check-up(s)`;
    }
    return `Exp: ${item.payload.description} | Date: ${item.payload.date} | Amount: ৳${item.payload.amount}`;
  };

  const formatDate = (timestamp) => {
    return new Date(timestamp).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="fade-in px-4">
      <div className="page-header px-0">
        <h1 className="text-xl font-bold">Cloud Synchronization</h1>
        <p className="text-xs text-text-muted">Manage your offline logs and sync status</p>
      </div>

      {/* Connectivity Pill Status */}
      <div className="sync-card mt-3" style={{ cursor: 'default' }}>
        <div className="sync-icon">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M5 12.55a11 11 0 0 1 14.08 0"></path>
            <path d="M1.42 9a16 16 0 0 1 21.16 0"></path>
            <path d="M8.53 16.11a6 6 0 0 1 6.95 0"></path>
          </svg>
        </div>
        <div className="sync-info">
          <div className="flex items-center gap-2">
            <span className="sync-status-text">{isOnline ? 'Online Status' : 'Offline Mode'}</span>
            <div className={`sync-dot ${!isOnline ? 'offline' : ''}`}></div>
          </div>
          <div className="sync-time">
            {isOnline ? 'Direct server connection established' : 'No connection. Logs are cached locally.'}
          </div>
        </div>
      </div>

      {/* Sync Action Trigger */}
      <div className="mt-4">
        <button
          onClick={handleSyncNow}
          className="btn btn-primary w-full h-12 flex items-center justify-center gap-2"
          disabled={isSyncing || pendingCount === 0 || !isOnline}
        >
          {isSyncing ? (
            <>
              <div className="spinner"></div>
              <span>Uploading Queue Data...</span>
            </>
          ) : (
            <>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"></path>
              </svg>
              <span>Sync {pendingCount} Pending Items Now</span>
            </>
          )}
        </button>
      </div>

      {/* Sync Queue section */}
      <div className="section-header mt-5">
        <span className="section-title">Pending queue ({queueItems.length})</span>
      </div>

      {queueItems.length === 0 ? (
        <div className="card text-center py-6 text-text-muted text-xs">
          No items waiting in the offline sync queue.
        </div>
      ) : (
        <div className="card p-0 overflow-hidden divide-y divide-border">
          {queueItems.map(item => (
            <div key={item.id} className="p-3 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-text-primary capitalize flex items-center gap-1.5">
                  {item.type === 'visit' ? '🌲 Visit Entry' : '৳ Expense Entry'}
                  <span className={`text-[9px] badge ${item.syncStatus === 'failed' ? 'badge-red' : 'badge-amber'}`}>
                    {item.syncStatus}
                  </span>
                </div>
                <div className="text-[10px] text-text-secondary mt-1 truncate">
                  {getLogDetails(item)}
                </div>
                {item.errorMessage && (
                  <div className="text-[9px] text-red mt-0.5 italic">
                    Error: {item.errorMessage}
                  </div>
                )}
              </div>
              <button
                onClick={(e) => handleDeleteQueueItem(item.id, e)}
                className="text-text-muted hover:text-red p-1 shrink-0"
                title="Remove from queue"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                </svg>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Sync History log */}
      <div className="section-header mt-5">
        <span className="section-title">Recent Sync History</span>
      </div>

      {historyItems.length === 0 ? (
        <div className="card text-center py-6 text-text-muted text-xs mb-8">
          No logs synced since launching.
        </div>
      ) : (
        <div className="card p-0 overflow-hidden divide-y divide-border mb-8">
          {historyItems.map(item => (
            <div key={item.id} className="p-3">
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold text-text-primary capitalize">
                  {item.type === 'visit' ? '🌲 Visit' : '৳ Expense'}
                </span>
                <span className="text-[10px] text-text-muted">{formatDate(item.timestamp)}</span>
              </div>
              <div className="text-[10px] text-text-secondary mt-1 truncate">
                {getLogDetails(item)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
