import { apiFetch } from './apiClient'
import type {
  ReaderListResponse,
  ReaderStockroomOption,
  CreateReaderRequest,
  UpdateReaderRequest,
  ReaderMutationResponse
} from '../types/reader'

const getApiBaseUrl = (): string => {
  const envUrl = (
    import.meta.env.VITE_API_URL ||
    import.meta.env.VITE_API_BASE_URL ||
    '/api'
  ).trim()

  if (envUrl.endsWith('/api')) {
    return envUrl
  }
  if (!envUrl || envUrl === '/') {
    return '/api'
  }
  return `${envUrl.replace(/\/+$/, '')}/api`
}

export const readerService = {
  async getReaders(params?: {
    stockroomId?: number
    search?: string
    page?: number
    pageSize?: number
  }): Promise<ReaderListResponse> {
    const qs = new URLSearchParams()
    if (params?.stockroomId && params.stockroomId > 0) {
      qs.set('stockroomId', String(params.stockroomId))
    }
    if (params?.search?.trim()) qs.set('search', params.search.trim())
    if (params?.page) qs.set('page', String(params.page))
    if (params?.pageSize) qs.set('pageSize', String(params.pageSize))

    const query = qs.toString()
    const res = await apiFetch(`${getApiBaseUrl()}/readers${query ? `?${query}` : ''}`, {
      headers: { Accept: 'application/json' }
    })
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      throw new Error(text || `Failed to load reader configurations (${res.status}).`)
    }
    return res.json()
  },

  async getStockrooms(): Promise<ReaderStockroomOption[]> {
    const res = await apiFetch(`${getApiBaseUrl()}/readers/stockrooms`, {
      headers: { Accept: 'application/json' }
    })
    if (!res.ok) {
      throw new Error(`Failed to load stockrooms (${res.status}).`)
    }
    return res.json()
  },

  async createReader(payload: CreateReaderRequest): Promise<ReaderMutationResponse> {
    const res = await apiFetch(`${getApiBaseUrl()}/readers`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    })
    return res.json()
  },

  async updateReader(
    readerConfigId: number,
    payload: UpdateReaderRequest
  ): Promise<ReaderMutationResponse> {
    const res = await apiFetch(`${getApiBaseUrl()}/readers/${readerConfigId}`, {
      method: 'PUT',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    })
    return res.json()
  }
}
