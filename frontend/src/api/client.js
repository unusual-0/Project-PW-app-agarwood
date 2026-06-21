export const getApiUrl = () => {
  return localStorage.getItem('VITE_API_URL') || import.meta.env.VITE_API_URL || 'http://localhost:3000';
};

export const getApiKey = () => {
  return localStorage.getItem('VITE_API_KEY') || import.meta.env.VITE_API_KEY || 'agarwood-secret-key-2026';
};

export async function request(endpoint, options = {}) {
  const url = `${getApiUrl()}${endpoint}`;
  const headers = {
    'Content-Type': 'application/json',
    'x-api-key': getApiKey(),
    ...options.headers,
  };

  const response = await fetch(url, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let errorText = 'Unknown error';
    try {
      const errJson = await response.json();
      errorText = errJson.message || JSON.stringify(errJson);
    } catch {
      errorText = await response.text().catch(() => 'Unknown error');
    }
    throw new Error(`API error (${response.status}): ${errorText}`);
  }

  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    return await response.json();
  }
  return await response.text();
}

export const apiClient = {
  getSites: () => request('/api/sites'),
  getTrees: (plotCode) => request(`/api/sites/${plotCode}/trees`),
  syncVisit: (payload) => request('/api/visits', {
    method: 'POST',
    body: JSON.stringify(payload)
  }),
  syncExpense: (payload) => request('/api/expenses', {
    method: 'POST',
    body: JSON.stringify(payload)
  }),
  checkHealth: () => request('/api/health')
};
