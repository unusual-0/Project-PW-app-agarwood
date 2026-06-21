import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useSync } from '../hooks/useSync';

export default function SyncIndicator() {
  const { isOnline, pendingCount } = useSync();
  const navigate = useNavigate();

  return (
    <div 
      className="notif-btn" 
      onClick={() => navigate('/sync')}
      title={isOnline ? 'Online - Logs synced' : 'Offline - Saved locally'}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"></path>
      </svg>
      {pendingCount > 0 ? (
        <span className="notif-dot bg-amber"></span>
      ) : (
        <span className={`notif-dot ${isOnline ? 'bg-green-bright' : 'bg-amber'}`}></span>
      )}
    </div>
  );
}
