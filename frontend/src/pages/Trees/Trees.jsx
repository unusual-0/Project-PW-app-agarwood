import React, { useState, useEffect } from 'react';
import { getLocalSites, getLocalTrees, saveLocalTrees, addToSyncQueue, db } from '../../db';
import { apiClient } from '../../api/client';
import { useSync } from '../../hooks/useSync';
import { useToast } from '../../Components/Toast';

export default function Trees() {
  const { isOnline } = useSync();
  const { showToast } = useToast();
  const [sites, setSites] = useState([]);
  const [selectedSite, setSelectedSite] = useState('');
  const [trees, setTrees] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [visitDate, setVisitDate] = useState(new Date().toISOString().split('T')[0]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Health check allocations for this visit:
  // Keyed by idMarker: { logType: 'healthy'|'damage'|'cut'|'skip', note: string }
  const [visitEntries, setVisitEntries] = useState({});

  // Active tree for editing notes in modal
  const [activeTree, setActiveTree] = useState(null);
  const [noteInput, setNoteInput] = useState('');

  // Load sites list
  useEffect(() => {
    getLocalSites().then((data) => {
      setSites(data);
      if (data.length > 0) {
        setSelectedSite(data[0].plotCode);
      }
    });
  }, []);

  // Fetch or load trees when site changes
  const loadTrees = async () => {
    if (!selectedSite) return;
    setLoading(true);
    try {
      if (isOnline) {
        const response = await apiClient.getTrees(selectedSite);
        if (response.status === 'success' && response.data) {
          await saveLocalTrees(selectedSite, response.data);
        }
      }
    } catch (err) {
      console.error('Failed to update trees list from backend:', err);
    } finally {
      const cached = await getLocalTrees(selectedSite);
      // Sort trees by ID Marker naturally if possible
      cached.sort((a, b) => {
        return a.idMarker.localeCompare(b.idMarker, undefined, { numeric: true, sensitivity: 'base' });
      });
      setTrees(cached);
      
      // Initialize visit entry status mapping
      const initialEntries = {};
      cached.forEach(t => {
        initialEntries[t.idMarker] = { logType: 'skip', note: '' };
      });
      setVisitEntries(initialEntries);
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTrees();
  }, [selectedSite, isOnline]);

  const updateEntryType = (idMarker, logType) => {
    setVisitEntries(prev => {
      const current = prev[idMarker] || { logType: 'skip', note: '' };
      // If setting to healthy, clear notes or set to 'ok'
      const note = logType === 'healthy' ? 'ok' : current.note;
      
      // If setting to damage or cut, prompt note input modal
      if (logType === 'damage' || logType === 'cut') {
        setActiveTree({ idMarker, logType });
        setNoteInput(current.note);
      }

      return {
        ...prev,
        [idMarker]: { logType, note }
      };
    });
  };

  const handleSaveModalNote = () => {
    if (!activeTree) return;
    setVisitEntries(prev => ({
      ...prev,
      [activeTree.idMarker]: {
        ...prev[activeTree.idMarker],
        note: noteInput
      }
    }));
    setActiveTree(null);
    setNoteInput('');
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);

    try {
      // Filter out 'skip' entries
      const entriesToSync = Object.entries(visitEntries)
        .filter(([_, value]) => value.logType !== 'skip')
        .map(([idMarker, value]) => ({
          idMarker,
          logType: value.logType,
          note: value.note || (value.logType === 'healthy' ? 'ok' : '')
        }));

      if (entriesToSync.length === 0) {
        showToast('Please log status for at least one tree', 'error');
        setSaving(false);
        return;
      }

      const payload = {
        plotCode: selectedSite,
        visitDate,
        entries: entriesToSync
      };

      // Add to IndexedDB sync queue
      await addToSyncQueue('visit', payload);
      showToast(`Logged ${entriesToSync.length} tree status checks offline!`, 'success');
      
      // Reset checks
      const reset = {};
      trees.forEach(t => {
        reset[t.idMarker] = { logType: 'skip', note: '' };
      });
      setVisitEntries(reset);
    } catch (err) {
      console.error(err);
      showToast('Failed to save visit entry', 'error');
    } finally {
      setSaving(false);
    }
  };

  const filteredTrees = trees.filter(t => 
    t.idMarker.toLowerCase().includes(searchQuery.toLowerCase()) ||
    t.lastKnownStatus.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="fade-in px-4">
      {/* Date & Site controls */}
      <form onSubmit={handleFormSubmit} className="mt-4 flex flex-col gap-3">
        <div className="flex gap-2">
          <div className="flex-1">
            <label className="input-label">Plot Site</label>
            <select
              className="input"
              value={selectedSite}
              onChange={(e) => setSelectedSite(e.target.value)}
            >
              {sites.map(s => (
                <option key={s.plotCode} value={s.plotCode}>{s.plotCode} - {s.location}</option>
              ))}
            </select>
          </div>
          <div className="flex-1">
            <label className="input-label">Visit Date</label>
            <input
              type="date"
              className="input"
              value={visitDate}
              onChange={(e) => setVisitDate(e.target.value)}
              required
            />
          </div>
        </div>

        {/* Search */}
        <div className="tree-search mt-1">
          <svg className="tree-search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
          <input
            type="text"
            className="input"
            placeholder="Search tree ID or status..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        {/* Tree List */}
        <div className="section-header mt-2">
          <span className="section-title">Trees list ({filteredTrees.length})</span>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <div className="spinner"></div>
          </div>
        ) : filteredTrees.length === 0 ? (
          <div className="card text-center py-12 text-text-muted">
            No trees cached for this site.
          </div>
        ) : (
          <div className="card p-0 divide-y divide-border max-h-[50vh] overflow-y-auto scrollbar-none">
            {filteredTrees.map((tree) => {
              const current = visitEntries[tree.idMarker] || { logType: 'skip', note: '' };
              const statusColor = (tree.lastKnownStatus || '').toLowerCase().includes('dead') ? 'text-red' : 'text-green-bright';

              return (
                <div key={tree.idMarker} className="flex items-center justify-between p-3 gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-text-primary text-sm flex items-center gap-1.5">
                      {tree.idMarker}
                      {current.logType !== 'skip' && (
                        <span className="badge badge-amber text-[9px] px-1.5 py-0">Pending sync</span>
                      )}
                    </div>
                    <div className="text-[11px] text-text-muted mt-0.5 truncate">
                      {tree.circumference && `Circum: ${tree.circumference}" | `}
                      Status: <span className={statusColor}>{tree.lastKnownStatus}</span>
                    </div>
                  </div>

                  {/* Picker buttons */}
                  <div className="flex gap-1 shrink-0">
                    <button
                      type="button"
                      className={`chip py-1 px-2.5 text-xs ${current.logType === 'healthy' ? 'active bg-green-dim' : ''}`}
                      onClick={() => updateEntryType(tree.idMarker, 'healthy')}
                    >
                      ✓
                    </button>
                    <button
                      type="button"
                      className={`chip py-1 px-2.5 text-xs ${current.logType === 'damage' ? 'active-gold bg-gold-dim' : ''}`}
                      onClick={() => updateEntryType(tree.idMarker, 'damage')}
                    >
                      ⚠️
                    </button>
                    <button
                      type="button"
                      className={`chip py-1 px-2.5 text-xs ${current.logType === 'cut' ? 'active-gold bg-red-dim border-red text-red' : ''}`}
                      onClick={() => updateEntryType(tree.idMarker, 'cut')}
                    >
                      ✂️
                    </button>
                    <button
                      type="button"
                      className={`chip py-1 px-2.5 text-xs ${current.logType === 'skip' ? 'bg-bg-elevated' : ''}`}
                      onClick={() => updateEntryType(tree.idMarker, 'skip')}
                    >
                      ⚪
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <button
          type="submit"
          className="btn btn-primary w-full mt-3 h-12"
          disabled={saving || loading}
        >
          {saving ? <div className="spinner"></div> : 'Save Visit to Offline Queue'}
        </button>
      </form>

      {/* Note input sheet modal */}
      {activeTree && (
        <div className="modal-overlay" onClick={() => setActiveTree(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">
                {activeTree.logType === 'damage' ? 'Log Damage Report' : 'Log Harvest details'} for {activeTree.idMarker}
              </h2>
              <button className="modal-close" onClick={() => setActiveTree(null)}>&times;</button>
            </div>
            <div className="modal-body flex flex-col gap-4">
              <div className="input-group">
                <label className="input-label">Details / Notes</label>
                <textarea
                  className="input"
                  rows="3"
                  placeholder={
                    activeTree.logType === 'damage' 
                      ? 'e.g. broken branches, termite infestation, 50% leaf loss' 
                      : 'e.g. tree cut, harvested 12.5 kg agarwood chip weight'
                  }
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  required
                />
              </div>
              <button 
                type="button" 
                className="btn btn-primary w-full"
                onClick={handleSaveModalNote}
              >
                Save Log Details
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
