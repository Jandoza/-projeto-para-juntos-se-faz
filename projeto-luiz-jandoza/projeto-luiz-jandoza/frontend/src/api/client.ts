import type {
  AuthResponse,
  CreatePaymentBody,
  EventItem,
  Health,
  Payment,
  PaymentDetail,
  PaymentList,
  PaymentStatus,
  User,
} from './types';

const BASE_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
const TOKEN_KEY = 'plj.token';

export interface FieldError {
  field: string;
  message: string;
}

export class ApiError extends Error {
  status: number;
  code: string;
  fields: FieldError[];

  constructor(status: number, code: string, message: string, fields: FieldError[] = []) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export const tokenStorage = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: () => void) => {
  onUnauthorized = fn;
};

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = tokenStorage.get();
  const headers = new Headers(init.headers);
  if (init.body) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}/api${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Não foi possível conectar ao servidor. Verifique sua conexão.');
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    if (response.status === 401 && token) onUnauthorized?.();
    const error = data?.error;
    throw new ApiError(
      response.status,
      error?.code ?? 'UNKNOWN',
      error?.message ?? 'Algo deu errado. Tente novamente.',
      Array.isArray(error?.details) ? error.details : [],
    );
  }
  return data as T;
}

export const api = {
  health: () => request<Health>('/health'),

  register: (body: { name: string; email: string; password: string }) =>
    request<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body: { email: string; password: string }) =>
    request<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  me: () => request<{ user: User }>('/auth/me'),

  events: () => request<{ events: EventItem[] }>('/events'),
  event: (id: string) => request<{ event: EventItem }>(`/events/${encodeURIComponent(id)}`),

  createPayment: (body: CreatePaymentBody) =>
    request<{ payment: Payment }>('/payments', { method: 'POST', body: JSON.stringify(body) }),
  payment: (id: string) => request<PaymentDetail>(`/payments/${encodeURIComponent(id)}`),
  payments: (params: { status?: PaymentStatus; page?: number }) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.page) qs.set('page', String(params.page));
    return request<PaymentList>(`/payments?${qs}`);
  },
  simulate: (id: string, outcome: 'PAID' | 'FAILED' | 'EXPIRED') =>
    request<PaymentDetail>(`/payments/${encodeURIComponent(id)}/simulate`, {
      method: 'POST',
      body: JSON.stringify({ outcome }),
    }),
};
