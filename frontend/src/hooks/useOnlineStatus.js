import { useState, useEffect } from 'react';
import { apiClient } from '../api/client';

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const handleOnline = () => {
      // Confirm actual server reachability via a ping to backend
      apiClient.checkHealth()
        .then(() => setIsOnline(true))
        .catch(() => setIsOnline(false));
    };

    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Initial check
    if (navigator.onLine) {
      handleOnline();
    }

    // Periodic ping check every 20 seconds
    const interval = setInterval(() => {
      if (navigator.onLine) {
        apiClient.checkHealth()
          .then(() => setIsOnline(true))
          .catch(() => setIsOnline(false));
      } else {
        setIsOnline(false);
      }
    }, 20000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(interval);
    };
  }, []);

  return isOnline;
}
