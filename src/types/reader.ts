export interface ReaderConfigItem {
  readerConfigId: number
  stockroomId?: number | null
  stockroomName: string
  readerMac: string
  readerIp?: string | null
  readerAntenna?: number | null
  createdDate?: string | null
  modifiedDate?: string | null
}

export interface ReaderStockroomOption {
  stockroomId: number
  stockroomName: string
}

export interface ReaderSummary {
  totalReaders: number
  configuredStockrooms: number
}

export interface ReaderPagination {
  page: number
  pageSize: number
  totalRecords: number
  totalPages: number
}

export interface ReaderListResponse {
  summary: ReaderSummary
  pagination: ReaderPagination
  readers: ReaderConfigItem[]
}

export interface CreateReaderRequest {
  stockroomId: number
  readerMac: string
  readerIp?: string | null
  readerAntenna?: number | null
}

export interface UpdateReaderRequest {
  stockroomId: number
  readerMac: string
  readerIp?: string | null
  readerAntenna?: number | null
}

export interface ReaderMutationResponse {
  success: boolean
  message: string
}
