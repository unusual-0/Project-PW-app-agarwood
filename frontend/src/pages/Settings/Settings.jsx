import React, { useState, useEffect } from 'react';
import { getApiUrl, getApiKey, apiClient } from '../../api/client';
import { db, saveLocalSites, saveLocalTrees, getLocalSites } from '../../db';
import { useToast } from '../../Components/Toast';

export default function Settings() {
  const { showToast } = () => {
    // Quick inline fallback just in case ToastProvider is unmounted
    try { return useToast(); } catch { return { showToast: console.log }; }
  };
  const toast = useToast();
  
  const [apiUrl, setApiUrl] = useState(getApiUrl());
  const [apiKey, setApiKey] = useState(getApiKey());
  const [sites, setSites] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadLocalSites = async () => {
    const data = await getLocalSites();
    setSites(data);
  };

  useEffect(() => {
    loadLocalSites();
  }, []);

  const handleSaveConfigs = () => {
    localStorage.setItem('VITE_API_URL', apiUrl.trim());
    localStorage.setItem('VITE_API_KEY', apiKey.trim());
    toast.showToast('Configurations saved successfully!', 'success');
  };

  const handleRefreshCache = async () => {
    setLoading(true);
    toast.showToast('Refreshing sites and trees cache from Google Sheets...', 'info');

    try {
      const siteRes = await apiClient.getSites();
      if (siteRes.status === 'success' && siteRes.data) {
        await saveLocalSites(siteRes.data);
        setSites(siteRes.data);

        // Fetch trees for all sites sequentially
        for (const site of siteRes.data) {
          const treeRes = await apiClient.getTrees(site.plotCode);
          if (treeRes.status === 'success' && treeRes.data) {
            await saveLocalTrees(site.plotCode, treeRes.data);
          }
        }
        toast.showToast('Cache refreshed successfully for all sites!', 'success');
      } else {
        throw new Error(siteRes.message || 'Endpoint error');
      }
    } catch (err) {
      console.error(err);
      toast.showToast(`Cache refresh failed: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleResetDatabase = async () => {
    const confirmWipe = window.confirm('DANGER: This will delete ALL local activities, sync queue records, site databases, and tree lists from this device. Please ensure all items are synced to Google Sheets first. Proceed?');
    if (confirmWipe) {
      const doubleConfirm = window.confirm('Are you absolutely sure? This cannot be undone.');
      if (doubleConfirm) {
        try {
          await db.delete();
          localStorage.removeItem('VITE_API_URL');
          localStorage.removeItem('VITE_API_KEY');
          toast.showToast('Local database and configurations wiped.', 'info');
          setTimeout(() => window.location.reload(), 1200);
        } catch (err) {
          toast.showToast('Failed to wipe database', 'error');
        }
      }
    }
  };

  return (
    <div className="fade-in px-4">
      <div className="page-header px-0">
        <h1 className="text-xl font-bold">App Settings</h1>
        <p className="text-xs text-text-muted">Configure endpoints, cache directories, and database settings</p>
      </div>

      {/* Backend endpoint config */}
      <div className="settings-section mt-4 mx-0">
        <div className="settings-section-title">Backend Connection</div>
        <div className="card flex flex-col gap-3">
          <div className="input-group mb-0">
            <label className="input-label">Backend URL</label>
            <input
              type="text"
              className="input"
              value={apiUrl}
              onChange={(e) => setApiUrl(e.target.value)}
              placeholder="e.g. http://localhost:3000"
            />
          </div>
          <div className="input-group mb-0">
            <label className="input-label">Shared API Key</label>
            <input
              type="password"
              className="input"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="e.g. agarwood-secret-key-2026"
            />
          </div>
          <button
            onClick={handleSaveConfigs}
            className="btn btn-primary w-full"
          >
            Save Configurations
          </button>
        </div>
      </div>

      {/* Cache refresh configurations */}
      <div className="settings-section mt-5 mx-0">
        <div className="settings-section-title">Data Caches & Sheets sync</div>
        <div className="card flex flex-col gap-2">
          <p className="text-[11px] text-text-secondary leading-relaxed">
            Forces a download of all plantation contracts and tree records from Google Sheets to the local offline database cache.
          </p>
          <button
            onClick={handleRefreshCache}
            className="btn btn-ghost w-full flex items-center justify-center gap-2 mt-1"
            disabled={loading}
          >
            {loading ? <div className="spinner"></div> : 'Download/Refresh Caches'}
          </button>
        </div>
      </div>

      {/* Site directory */}
      <div className="settings-section mt-5 mx-0">
        <div className="settings-section-title">Plot Sites Directory ({sites.length})</div>
        <div className="card p-0 max-h-[30vh] overflow-y-auto divide-y divide-border">
          {sites.map(s => (
            <div key={s.plotCode} className="flex justify-between items-center p-3 text-xs">
              <div>
                <span className="font-semibold text-text-primary">{s.plotCode}</span>
                <div className="text-[10px] text-text-muted mt-0.5">{s.location}</div>
              </div>
              <div className="text-right">
                <span className="text-gold font-bold">{s.numberOfTrees} Trees</span>
                <div className="text-[10px] text-text-muted mt-0.5">End: {s.endOfTerm}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Dangerous Operations */}
      <div className="settings-section mt-5 mx-0 mb-8">
        <div className="settings-section-title text-red">Danger Area</div>
        <div className="card border-red bg-red-dim/10 flex flex-col gap-2">
          <p className="text-[11px] text-red leading-relaxed">
            Wipes all offline database structures, pending visits, local activities logs, and saved server credentials.
          </p>
          <button
            onClick={handleResetDatabase}
            className="btn btn-ghost w-full border-red text-red hover:bg-red-dim mt-1"
          >
            Wipe Local DB & Reset App
          </button>
        </div>
      </div>
    </div>
  );
}
