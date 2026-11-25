import axios from 'axios';

const configuredApiUrl = import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, '');

export const api = axios.create({
  baseURL: configuredApiUrl || '/api',
  withCredentials: true,
});

export function apiErrorMessage(error, fallback) {
  const payload = error?.response?.data;
  const candidate = payload?.error ?? payload?.message ?? error?.message;

  if (typeof candidate === 'string' && candidate.trim()) return candidate;
  if (candidate && typeof candidate === 'object' && typeof candidate.message === 'string') {
    return candidate.message;
  }

  return fallback;
}
