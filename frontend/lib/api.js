'use client';

import { API_URL } from '@/lib/config';
import { useAuthStore } from '@/store/auth-store';
import { useTableStore } from '@/store/table-store';

export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

const buildUrl = (path, query) => {
  const url = new URL(`${API_URL}/api${path}`);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v);
    }
  }
  return url.toString();
};

/**
 * @param {string} path  e.g. '/orders'
 * @param {object} opts
 * @param {'staff'|'customer'|'none'} [opts.auth='staff']
 * @param {'json'|'blob'} [opts.responseType='json']
 */
export async function api(path, { method = 'GET', body, query, auth = 'staff', responseType = 'json', formData, signal } = {}, retried = false) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth === 'staff') {
    const token = useAuthStore.getState().accessToken;
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  if (auth === 'customer') {
    const token = useTableStore.getState().sessionToken;
    if (token) headers['X-Table-Session'] = token;
  }

  let res;
  try {
    res = await fetch(buildUrl(path, query), {
      method,
      headers,
      body: formData ?? (body !== undefined ? JSON.stringify(body) : undefined),
      credentials: 'include',
      signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
  }

  if (res.status === 401 && auth === 'staff' && !retried) {
    const token = await useAuthStore.getState().refresh();
    if (token) return api(path, { method, body, query, auth, responseType, formData, signal }, true);
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let details;
    try {
      const data = await res.json();
      message = data.message || message;
      details = data.details;
    } catch {
      /* non-JSON error */
    }
    throw new ApiError(message, res.status, details);
  }

  if (responseType === 'blob') {
    const blob = await res.blob();
    const disposition = res.headers.get('Content-Disposition') || '';
    const filename = /filename="?([^";]+)"?/.exec(disposition)?.[1];
    return { blob, filename };
  }
  const data = await res.json();
  return data.data !== undefined ? data.data : data;
}

/** Downloads a file from an authenticated endpoint. */
export async function download(path, { query, auth = 'staff', fallbackName = 'download' } = {}) {
  const { blob, filename } = await api(path, { query, auth, responseType: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
