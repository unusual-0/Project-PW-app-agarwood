import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getLocalSites, saveLocalSites, getLocalTrees, saveLocalTrees, db } from '../../db';
import { apiClient } from '../../api/client';
import { useSync } from '../../hooks/useSync';
import { useToast } from '../../Components/Toast';

export default function Home() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { isOnline, pendingCount, syncAll, isSyncing } = useSync();
  const [sites, setSites] = useState([]);
  const [selectedSite, setSelectedSite] = useState('ALL');
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState({
    totalTrees: 0,
    alive: 0,
    dead: 0,
    other: 0,
  });
  const [recentLogs, setRecentLogs] = useState([]);

  // Fetch sites and load from cache
  const loadSites = async () => {
    setLoading(true);
    try {
      if (isOnline) {
        const response = await apiClient.getSites();
        if (response.status === 'success' && response.data) {
          await saveLocalSites(response.data);
          // Cache trees for all sites in background to enable offline search/visit logging
          response.data.forEach(async (site) => {
            try {
              const treeRes = await apiClient.getTrees(site.plotCode);
              if (treeRes.status === 'success' && treeRes.data) {
                await saveLocalTrees(site.plotCode, treeRes.data);
              }
            } catch (err) {
              console.error(`Background tree cache failed for ${site.plotCode}:`, err);
            }
          });
        }
      }
    } catch (err) {
      console.error('Failed to fetch live sites:', err);
    } finally {
      const cachedSites = await getLocalSites();
      setSites(cachedSites);
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSites();
  }, [isOnline]);

  // Compute stats based on selected site
  const computeStats = async () => {
    try {
      const allCachedTrees = await db.trees.toArray();
      let filteredTrees = allCachedTrees;

      if (selectedSite !== 'ALL') {
        filteredTrees = allCachedTrees.filter(t => t.plotCode === selectedSite);
      }

      let total = 0;
      if (selectedSite === 'ALL') {
        total = sites.reduce((sum, s) => sum + (s.numberOfTrees || 0), 0);
      } else {
        const current = sites.find(s => s.plotCode === selectedSite);
        total = current ? current.numberOfTrees : filteredTrees.length;
      }

      let alive = 0;
      let dead = 0;
      let other = 0;

      filteredTrees.forEach(t => {
        const status = (t.lastKnownStatus || '').toLowerCase();
        if (status.includes('dead')) {
          dead++;
        } else if (status.includes('gone') || status.includes('missing')) {
          other++;
        } else if (status.includes('ok') || status.includes('alive') || status !== '') {
          alive++;
        } else {
          other++;
        }
      });

      setStats({
        totalTrees: total || filteredTrees.length,
        alive,
        dead,
        other,
      });

      // Load recent logs from activity log & sync queue
      const queue = await db.syncQueue.toArray();
      const history = await db.activityLog.toArray();

      const combined = [
        ...queue.map(q => ({ ...q, source: 'queue' })),
        ...history.map(h => ({ ...h, source: 'history' }))
      ];

      // Sort by newest first
      combined.sort((a, b) => b.timestamp - a.timestamp);
      setRecentLogs(combined.slice(0, 5));

    } catch (err) {
      console.error('Failed to compute stats:', err);
    }
  };

  useEffect(() => {
    computeStats();
  }, [sites, selectedSite]);

  const handleManualSync = async () => {
    if (!isOnline) {
      showToast('Cannot sync: Device is offline', 'error');
      return;
    }
    showToast('Syncing local entries with Google Sheets...', 'info');
    await syncAll();
    showToast('Sync finished!', 'success');
    computeStats();
  };

  const getLogTitle = (log) => {
    if (log.type === 'visit') {
      const entryCount = log.payload.entries?.length || 0;
      return `Visit to ${log.payload.plotCode} (${entryCount} trees)`;
    }
    return `${log.payload.type === 'transaction' ? 'Credit' : 'Debit'} - ${log.payload.category || 'Expense'}`;
  };

  return (
    <div className="fade-in">
      {/* Site Selector horizontal chips */}
      <div className="site-selector mt-4">
        <button 
          className={`site-chip ${selectedSite === 'ALL' ? 'active' : ''}`}
          onClick={() => setSelectedSite('ALL')}
        >
          ALL SITES
        </button>
        {sites.map(s => (
          <button
            key={s.plotCode}
            className={`site-chip ${selectedSite === s.plotCode ? 'active' : ''}`}
            onClick={() => setSelectedSite(s.plotCode)}
          >
            {s.plotCode}
          </button>
        ))}
      </div>

      {/* Sync Banner */}
      <div className="sync-card mt-3 mx-4" onClick={() => navigate('/sync')}>
        <div className="sync-icon">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"></path>
          </svg>
        </div>
        <div className="sync-info">
          <div className="flex items-center gap-2">
            <span className="sync-status-text">{isOnline ? 'Online' : 'Offline Mode'}</span>
            <div className={`sync-dot ${!isOnline ? 'offline' : ''}`}></div>
          </div>
          <div className="sync-time">
            {pendingCount > 0 ? (
              <span className="text-amber font-medium">{pendingCount} logs queued for Google Sheets</span>
            ) : (
              'All database records fully in sync'
            )}
          </div>
        </div>
        <div>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="9 18 15 12 9 6"></polyline>
          </svg>
        </div>
      </div>

      {/* Main Stats Card */}
      <div className="stat-row mt-3">
        <div className="stat-card" onClick={() => navigate('/trees')}>
          <div className="stat-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"></path>
            </svg>
          </div>
          <div>
            <div className="stat-label">Total Trees</div>
            <div className="stat-value">{stats.totalTrees}</div>
            <div className="stat-sub">Site: {selectedSite}</div>
          </div>
        </div>

        <div className="stat-card" onClick={() => navigate('/expenses')}>
          <div className="stat-icon bg-gold-dim text-gold">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="12" y1="1" x2="12" y2="23"></line>
              <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path>
            </svg>
          </div>
          <div>
            <div className="stat-label">Ledger Ops</div>
            <div className="stat-value text-gold">Cash</div>
            <div className="stat-sub">Tab: Expenses</div>
          </div>
        </div>
      </div>

      {/* Quick Action Button Box */}
      {pendingCount > 0 && (
        <div className="pending-banner mx-4 mt-1" onClick={handleManualSync}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-amber">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="8" x2="12" y2="12"></line>
            <line x1="12" y1="16" x2="12.01" y2="16"></line>
          </svg>
          <span className="pending-banner-text">
            {isSyncing ? 'Synchronizing now...' : `${pendingCount} entries to sync. Tap to upload.`}
          </span>
        </div>
      )}

      {/* 4-Column Mini Grid */}
      <div className="mini-stats mt-3">
        <div className="mini-stat">
          <div className="mini-stat-icon">🌿</div>
          <div className="mini-stat-label">Alive Count</div>
          <div className="mini-stat-value text-green-bright">{stats.alive}</div>
        </div>
        <div className="mini-stat">
          <div className="mini-stat-icon text-red">💀</div>
          <div className="mini-stat-label">Dead Trees</div>
          <div className="mini-stat-value text-red">{stats.dead}</div>
        </div>
        <div className="mini-stat">
          <div className="mini-stat-icon text-gold">📁</div>
          <div className="mini-stat-label">Total Plots</div>
          <div className="mini-stat-value text-gold">{sites.length}</div>
        </div>
        <div className="mini-stat">
          <div className="mini-stat-icon text-amber">⏳</div>
          <div className="mini-stat-label">Unsynced</div>
          <div className="mini-stat-value text-amber">{pendingCount}</div>
        </div>
      </div>

      {/* Activity Log list */}
      <div className="activity-list mt-4 px-4">
        <div className="section-header">
          <span className="section-title">Recent Activity Logs</span>
          <span className="section-link" onClick={() => navigate('/sync')}>
            View All
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polyline points="9 18 15 12 9 6"></polyline>
            </svg>
          </span>
        </div>

        {recentLogs.length === 0 ? (
          <div className="card text-center py-8 text-text-muted">
            <p className="text-xs">No recent logs found. Start check-ups by going to the Trees tab.</p>
          </div>
        ) : (
          <div className="card p-0 overflow-hidden">
            {recentLogs.map((log, idx) => (
              <div key={idx} className="activity-item px-4">
                <div className={`activity-item-icon ${log.type === 'expense' ? 'expense' : ''}`}>
                  {log.type === 'visit' ? '🌲' : '৳'}
                </div>
                <div className="activity-item-info">
                  <div className="activity-item-name">{getLogTitle(log)}</div>
                  <div className="activity-item-id">
                    {log.type === 'visit' ? log.payload.visitDate : log.payload.description}
                  </div>
                </div>
                <div className="text-right flex flex-col items-end gap-1">
                  {log.payload.amount && (
                    <span className="font-semibold text-gold">৳{log.payload.amount}</span>
                  )}
                  <span className={`badge ${log.source === 'history' ? 'badge-green' : 'badge-amber'}`}>
                    {log.source === 'history' ? 'synced' : 'pending'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}