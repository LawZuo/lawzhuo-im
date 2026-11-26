import { realApi } from './real'
import { mockApi } from './mock'
import { USE_MOCK } from './request'

/** 按 VITE_USE_MOCK 选择真实后端或内置演示数据；两套实现保持相同接口形状。 */
export const api: typeof realApi = USE_MOCK ? (mockApi as unknown as typeof realApi) : realApi

export { USE_MOCK, API_BASE_URL, getToken, setToken, clearToken, ApiError } from './request'
