/**
 * API Client utility for Admin_bee_web connecting to beeproperties.admin.webapi.
 * Standardizes HTTP calls, header injection, query serialization, and SuccessResponse unwrapping.
 */

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5286/api';

/**
 * Builds URL with query parameters
 */
function buildQueryUrl(endpoint, params = {}) {
  const url = endpoint.startsWith('http') ? new URL(endpoint) : new URL(`${BASE_URL.replace(/\/+$/, '')}/${endpoint.replace(/^\/+/, '')}`);
  
  if (params && typeof params === 'object') {
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        url.searchParams.append(key, String(val));
      }
    });
  }
  return url.toString();
}

/**
 * Core HTTP Request Wrapper
 */
async function request(endpoint, { method = 'GET', body = null, params = null, headers = {} } = {}) {
  const targetUrl = buildQueryUrl(endpoint, params);

  const requestHeaders = {
    'Accept': 'application/json',
    ...headers
  };

  if (body !== null && !(body instanceof FormData)) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  // Inject authentication token if saved in session
  const token = sessionStorage.getItem('bee_admin_token');
  if (token) {
    requestHeaders['Authorization'] = `Bearer ${token}`;
  }

  const options = {
    method,
    headers: requestHeaders
  };

  if (body !== null) {
    options.body = body instanceof FormData ? body : JSON.stringify(body);
  }

  try {
    const response = await fetch(targetUrl, options);

    if (response.status === 204) {
      return { success: true };
    }

    const contentType = response.headers.get('content-type') || '';
    let result = null;

    if (contentType.includes('application/json')) {
      result = await response.json();
    } else {
      const text = await response.text();
      result = { message: text };
    }

    if (!response.ok) {
      const errorMsg = result?.message || result?.title || `Request failed with status ${response.status}`;
      const err = new Error(errorMsg);
      err.status = response.status;
      err.data = result;
      throw err;
    }

    // Automatically unwrap standard SuccessResponse<T> from beeproperties.admin.webapi
    if (result && typeof result === 'object' && 'data' in result && 'success' in result) {
      return result.data;
    }

    return result;
  } catch (error) {
    // Re-throw with helpful diagnostics
    if (error.name === 'TypeError' && error.message.includes('fetch')) {
      console.warn(`[API Client] Unable to reach backend at ${targetUrl}. Ensure Web API is running on ${BASE_URL}.`);
    }
    throw error;
  }
}

export const apiClient = {
  get: (endpoint, params = null, headers = {}) => request(endpoint, { method: 'GET', params, headers }),
  post: (endpoint, body = null, params = null, headers = {}) => request(endpoint, { method: 'POST', body, params, headers }),
  put: (endpoint, body = null, params = null, headers = {}) => request(endpoint, { method: 'PUT', body, params, headers }),
  patch: (endpoint, body = null, params = null, headers = {}) => request(endpoint, { method: 'PATCH', body, params, headers }),
  del: (endpoint, params = null, headers = {}) => request(endpoint, { method: 'DELETE', params, headers })
};

export default apiClient;
