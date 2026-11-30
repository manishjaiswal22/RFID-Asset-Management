export interface StockroomDashboardParams {
  stockroomId?: number
  page?: number
  pageSize?: number
  search?: string
  sortBy?: 'DATE_TIME' | 'ASSET_TAG' | 'SERIAL_NO' | 'MAKE_MODEL' | 'DESCRIPTION' | 'MOVE' | string
  sortDesc?: boolean
  fromDate?: string
  toDate?: string
}

export interface StockroomSummary {
  stockroomId: number | null
  stockroomName: string
  totalTaggedAssets: number
  assetIssuance: number
  availableAssets: number
  serverTime?: string
}

export interface LatestAssetRead {
  assetId: number
  assetTag: string
  serialNumber: string
  makeModel: string
  assetType: string
  subAssetType: string
  assetDescription: string
  stockroomName: string
  assetState: string
  substate?: string
  serviceRequest: string
  rfidEpc: string
  move: string
  movementDateTime: string
}

export interface StockroomPagination {
  page: number
  pageSize: number
  totalRecords: number
  totalPages: number
}

export interface StockroomMovementRow {
  assetId: number
  movementDateTime: string
  assetTag: string
  serialNumber: string
  makeModel: string
  assetDescription: string
  assetType: string
  subAssetType: string
  assetState: string
  substate?: string
  rfidEpc: string
  move: string
  stockroomName?: string
  serviceRequest?: string
}

export interface StockroomDashboardResponse {
  summary: StockroomSummary
  latestAssetRead: LatestAssetRead | null
  pagination: StockroomPagination
  rows: StockroomMovementRow[]
}

export type StockroomAllAssetsSortBy =
  | 'ASSET_TAG'
  | 'SERIAL_NO'
  | 'MAKE_MODEL'
  | 'DESCRIPTION'
  | 'STATE'
  | 'SUBSTATE'
  | 'LOCATION'

export interface StockroomAllAssetsParams {
  stockroomId?: number
  page?: number
  pageSize?: number
  search?: string
  sortBy?: StockroomAllAssetsSortBy | string
  sortDesc?: boolean
}

export interface StockroomAllAssetsSummary {
  stockroomId: number | null
  stockroomName: string
  totalTaggedAssets: number
}

export interface StockroomAllAssetRow {
  assetId: number
  stockroomId: number
  stockroomName: string
  assetTag: string
  serialNumber: string
  makeModel: string
  assetDescription: string
  assetType: string
  subAssetType: string
  assetState: string
  substate: string
  assetRegion: string
  assetLocation: string
  serviceRequest: string
  assignedTo: string
  rfidEpc: string
  taggedDate?: string | null
}

export interface StockroomAllAssetsResponse {
  summary: StockroomAllAssetsSummary
  pagination: StockroomPagination
  rows: StockroomAllAssetRow[]
}

export interface AssetDetailParams {
  stockroomId?: number
  assetId?: number
  assetTag?: string
  serialNumber?: string
}

export interface AssetDetail {
  assetId: number
  assetTag: string
  assetTagRevised: string
  assetNumber: string
  sapAssetNo: string
  serviceRequest: string
  serialNumber: string
  makeModel: string
  assetDescription: string
  assetType: string
  subAssetType: string
  assetState: string
  substate: string
  stockroomId: number | null
  stockroomName: string
  stockroomType: string
  plant: string
  storageLocation: string
  assetRegion: string
  assetLocation: string
  assetSubLocation: string
  assignedTo: string
  assignedEmployeeNumber: string
  reservedFor: string
  reservedEmployeeNumber: string
  assetCapitalizationDate: string
  eolDate: string
  taggingStatus: string
  taggingDateTime: string
  taggedBy: string
  rfidEpc: string
  move: string
  movementDateTime?: string | null
  outDateTime?: string | null
  inDateTime?: string | null
  readerMac: string
  readerAntenna: string
}
