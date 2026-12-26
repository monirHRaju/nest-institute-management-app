import axios from 'axios';

// The base URL for all API requests
export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true, // Crucial for sending/receiving httpOnly cookies (refresh_token)
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * Setup interceptors to handle automatic token refresh.
 * This is primarily for the client side.
 * We don't attach the access token here automatically for every request
 * because in Next.js Server Components, we have to pass it explicitly from cookies.
 *
 * For client components, we will store the access token in memory or a client-accessible cookie.
 * In this implementation (from Segment 1.4 requirements), the access token is stored in
 * a Next.js cookie ("access_token") so both server and client can read it.
 */
apiClient.interceptors.request.use((config) => {
  // If running in browser, we can read the access_token from document.cookie
  if (typeof document !== 'undefined') {
    const match = document.cookie.match(new RegExp('(^| )access_token=([^;]+)'));
    if (match && match[2]) {
      config.headers.Authorization = `Bearer ${match[2]}`;
    }
  }
  return config;
});

let pendingRefresh: Promise<string> | undefined;
let signingOut = false;

function clearAccessToken() {
  document.cookie = 'access_token=; path=/; max-age=0; SameSite=Strict';
}

async function refreshAccess() {
  try {
    const response = await axios.post(
      `${API_BASE_URL}/auth/refresh`,
      {},
      { withCredentials: true, timeout: 15000 },
    );
    const token: string = response.data.data.accessToken;
    if (!signingOut) {
      document.cookie = `access_token=${token}; path=/; max-age=900; SameSite=Strict`;
    }
    return token;
  } catch (error) {
    if (!signingOut && axios.isAxiosError(error) && error.response?.status === 401) {
      clearAccessToken();
      window.location.replace('/login');
    }
    throw error;
  } finally {
    pendingRefresh = undefined;
  }
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const request = error.config;
    if (
      typeof document === 'undefined' ||
      signingOut ||
      error.response?.status !== 401 ||
      !request ||
      request._retry ||
      ['/auth/login', '/auth/logout', '/auth/refresh'].includes(request.url)
    ) {
      throw error;
    }

    // Every waiter gets at most one retry, including those joining a refresh in progress.
    request._retry = true;
    const token = await (pendingRefresh ??= refreshAccess());
    if (signingOut) throw error;
    request.headers.Authorization = `Bearer ${token}`;
    return apiClient(request);
  },
);

export async function logout() {
  signingOut = true;
  try {
    // Let the browser receive a rotating cookie before sending the logout request.
    await pendingRefresh?.catch(() => undefined);
    await apiClient.post('/auth/logout', {}, { timeout: 15000 });
    clearAccessToken();
  } catch (error) {
    signingOut = false;
    throw error;
  }
}

export async function get<T>(url: string, config = {}): Promise<T> {
  const response = await apiClient.get<T>(url, config);
  return response.data;
}

export async function post<T>(url: string, data?: any, config = {}): Promise<T> {
  const response = await apiClient.post<T>(url, data, config);
  return response.data;
}

export async function patch<T>(url: string, data?: any, config = {}): Promise<T> {
  const response = await apiClient.patch<T>(url, data, config);
  return response.data;
}

export async function put<T>(url: string, data?: any, config = {}): Promise<T> {
  const response = await apiClient.put<T>(url, data, config);
  return response.data;
}

export async function del<T>(url: string, config = {}): Promise<T> {
  const response = await apiClient.delete<T>(url, config);
  return response.data;
}
