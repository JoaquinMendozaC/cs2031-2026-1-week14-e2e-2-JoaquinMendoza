import axios from 'axios';
import type {
  ApiErrorPayload,
  AuthResponse,
  CreateTripPayload,
  LoginPayload,
  RateTripPayload,
  RegisterPayload,
  Trip,
  User,
} from './types';

export const TOKEN_KEY = 'uber_clone_token';

const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8080';

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      window.dispatchEvent(new Event('auth:expired'));
    }
    return Promise.reject(error);
  },
);

export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<ApiErrorPayload>(error)) {
    const data = error.response?.data;
    if (data) {
      if (data.error) {
        return data.error;
      }
      const validationErrors = Object.entries(data)
        .map(([field, message]) => `${field}: ${message}`)
        .join(' · ');
      if (validationErrors) {
        return validationErrors;
      }
    }
    if (error.message) {
      return error.message;
    }
  }
  return 'No se pudo completar la operacion.';
}

export async function login(payload: LoginPayload): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/auth/login', payload);
  return data;
}

export async function register(payload: RegisterPayload): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/auth/register', payload);
  return data;
}

export async function getMe(): Promise<User> {
  const { data } = await api.get<User>('/users/me');
  return data;
}

export async function getAvailableDrivers(): Promise<User[]> {
  const { data } = await api.get<User[]>('/drivers/available');
  return data;
}

export async function createTrip(payload: CreateTripPayload): Promise<Trip> {
  const { data } = await api.post<Trip>('/trips', payload);
  return data;
}

export async function getPassengerTrips(): Promise<Trip[]> {
  const { data } = await api.get<Trip[]>('/trips');
  return data;
}

export async function getPendingTrips(): Promise<Trip[]> {
  const { data } = await api.get<Trip[]>('/trips/pending');
  return data;
}

export async function getDriverTrips(): Promise<Trip[]> {
  const { data } = await api.get<Trip[]>('/trips/my');
  return data;
}

export async function getTrip(id: number): Promise<Trip> {
  const { data } = await api.get<Trip>(`/trips/${id}`);
  return data;
}

export async function acceptTrip(id: number): Promise<Trip> {
  const { data } = await api.patch<Trip>(`/trips/${id}/accept`);
  return data;
}

export async function completeTrip(id: number): Promise<Trip> {
  const { data } = await api.patch<Trip>(`/trips/${id}/complete`);
  return data;
}

export async function rateTrip(id: number, payload: RateTripPayload): Promise<Trip> {
  const { data } = await api.post<Trip>(`/trips/${id}/rate`, payload);
  return data;
}
