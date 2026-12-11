import type { R } from '@/types/api'

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false'

const TOKEN_KEY = 'im-web-access-token'

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY)
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly code: number,
    public readonly status: number
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

/** 超出 JS 安全整数范围的数字转成字符串，避免雪花 ID 精度丢失。 */
function parseJson(text: string): unknown {
  return JSON.parse(text, (_key, value) => {
    if (typeof value === 'number' && !Number.isSafeInteger(value)) {
      return String(value)
    }
    return value
  })
}

interface RequestOptions extends RequestInit {
  headers?: Record<string, string>
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers || {})
  }
  const token = getToken()
  if (token && !headers.Authorization && !headers.refreshToken) {
    headers.Authorization = `Bearer ${token}`
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers
    })
  } catch {
    throw new ApiError('无法连接服务端，请检查网络或后端是否已启动', -1, 0)
  }

  const text = await response.text()
  let body: R<T> | null = null
  try {
    body = text ? (parseJson(text) as R<T>) : null
  } catch {
    throw new ApiError('服务端返回了无法解析的响应', -1, response.status)
  }

  if (!body) {
    throw new ApiError('服务端返回空响应', -1, response.status)
  }
  if (!response.ok || body.code !== 200) {
    throw new ApiError(body.message || '请求失败', body.code, response.status)
  }
  return body.data
}

export function httpGet<T>(path: string, params?: Record<string, string | number | undefined>): Promise<T> {
  const search = new URLSearchParams()
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value))
  })
  const query = search.toString()
  return request<T>(query ? `${path}?${query}` : path, { method: 'GET' })
}

export function httpPost<T>(path: string, body?: unknown, headers?: Record<string, string>): Promise<T> {
  return request<T>(path, {
    method: 'POST',
    body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
    headers
  })
}

export function httpPut<T>(path: string, body?: unknown, headers?: Record<string, string>): Promise<T> {
  return request<T>(path, {
    method: 'PUT',
    body: body === undefined ? undefined : JSON.stringify(body),
    headers
  })
}

export function httpDelete<T>(path: string): Promise<T> {
  return request<T>(path, { method: 'DELETE' })
}
