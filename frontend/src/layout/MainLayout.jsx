import React from 'react';
import { Outlet } from 'react-router-dom';
import { ToastProvider } from '../Components/Toast';
import BottomNav from '../Components/BottomNav';
import SyncIndicator from '../Components/SyncIndicator';

export default function MainLayout() {
  return (
    <ToastProvider>
      {/* App Header */}
      <header className="app-header">
        <div className="app-logo">
          <div className="app-logo-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-gold">
              <path d="M12 2L2 22h20L12 2z"></path>
              <path d="M12 18l-3-6h6l-3 6z"></path>
            </svg>
          </div>
          <div className="app-logo-text">
            <h1>AGARWOOD</h1>
            <p>Field Operations</p>
          </div>
        </div>
        <SyncIndicator />
      </header>

      {/* Main Page Content */}
      <main className="page-content">
        <Outlet />
      </main>

      {/* Bottom Nav */}
      <BottomNav />
    </ToastProvider>
  );
}