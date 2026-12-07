import React, { useState, useEffect, useMemo, useRef } from 'react'
import {
  Building2,
  Tag,
  ArrowDownLeft,
  ArrowUpRight,
  Clock
} from 'lucide-react'
import TickerNumber from './TickerNumber'
import StoreFilter, { type StoreItem } from './StoreFilter'
import StoreAssetsTable, {
  type StoreAssetRecord,
  type SortField,
  type SortOrder
} from './StoreAssetsTable'
import { dashboardService } from '../services/dashboardService'
import { authService } from '../services/authService'
import { signalrService } from '../services/signalrService'
import type { AuthUser } from '../types/auth'
import type { ApiStockroom } from '../types/stockroom'
import type {
  CentralDashboardSummary,
  CentralDashboardPagination
} from '../types/centralDashboard'
import { extractMoveFromJson, normalizeMove } from '../utils/moveUtils'
import ConnectionStatusPill from './ConnectionStatusPill'
import { useDebounce } from '../utils/useDebounce'

interface CentralDashboardProps {
  currentUser?: AuthUser | null
  onNavigateToStore?: (storeId: string) => void
  initialSearchQuery?: string
  onSearchQueryChange?: (query: string) => void
}

export const CentralDashboard: React.FC<CentralDashboardProps> = ({
  currentUser,
  onNavigateToStore,
  initialSearchQuery = '',
  onSearchQueryChange
}) => {
  const activeUser = currentUser ?? authService.getUser()
  const isAdmin = (activeUser?.userType || '').toUpperCase() === 'ADMIN'

  const [summary, setSummary] = useState<CentralDashboardSummary>({
    totalStockRooms: 0,
    totalTaggedAssets: 0,
    assetIssuance: 0,
    availableAssets: 0
  })
  const [tableRows, setTableRows] = useState<StoreAssetRecord[]>([])
  const [pagination, setPagination] = useState<CentralDashboardPagination>({
    page: 1,
    pageSize: 10,
    totalRecords: 0,
    totalPages: 1
  })
  const [isLoading, setIsLoading] = useState(false)
  const [apiStockrooms, setApiStockrooms] = useState<ApiStockroom[]>([])
  const [currentTime, setCurrentTime] = useState<Date>(() => new Date())
  // Always default to 'all' so returning to Central Dashboard shows all stockrooms
  const [selectedStore, setSelectedStore] = useState('all')

  const [searchQuery, setSearchQuery] = useState(initialSearchQuery)
  // Debounce stockroom table search query by 300ms to prevent rapid API requests
  const debouncedSearch = useDebounce(searchQuery, 300)
  const [sortField, setSortField] = useState<SortField>('totalAssets')
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc')
  const [rowsPerPage, setRowsPerPage] = useState<number | 'all'>(10)
  const [currentPage, setCurrentPage] = useState<number>(1)
  const [realtimeRefreshTick, setRealtimeRefreshTick] = useState<number>(0)
  const [promotedStoreId, setPromotedStoreId] = useState<string | null>(null)
  const [promotedMove, setPromotedMove] = useState<'IN' | 'OUT' | null>(null)
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Cleanup highlight timer on unmount
  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current)
    }
  }, [])

  const cardsRef = useRef<HTMLDivElement>(null)
  const [cardsBottomOffset, setCardsBottomOffset] = useState<number>(210)

  // Measure exact bottom position of cards container when stuck below navbar
  useEffect(() => {
    const updateOffset = () => {
      if (cardsRef.current) {
        const headerEl = document.querySelector('header')
        const headerH = headerEl ? headerEl.offsetHeight : (window.innerWidth >= 640 ? 56 : 48)
        setCardsBottomOffset(headerH + cardsRef.current.offsetHeight)
      }
    }
    updateOffset()
    const ro = new ResizeObserver(updateOffset)
    if (cardsRef.current) ro.observe(cardsRef.current)
    window.addEventListener('resize', updateOffset)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', updateOffset)
    }
  }, [])

  // Reset to first page when debounced search query changes
  useEffect(() => {
    setCurrentPage(1)
  }, [debouncedSearch])

  const handleSearchChange = (q: string) => {
    setSearchQuery(q)
    onSearchQueryChange?.(q)
  }

  // Fetch stockrooms list for top dropdown
  useEffect(() => {
    let mounted = true
    dashboardService
      .getStockrooms()
      .then((data) => {
        if (mounted && data?.length) {
          setApiStockrooms(data)
        }
      })
      .catch((err) => {
        console.warn('CentralDashboard: Could not fetch stockrooms from API', err)
      })

    return () => {
      mounted = false
    }
  }, [])

  // Resolve selectedStore ID to numeric stockroomId for API
  const resolvedStockroomId = useMemo(() => {
    if (!selectedStore || selectedStore === 'all') return undefined
    const num = parseInt(selectedStore.replace(/^stock-/, ''), 10)
    if (!isNaN(num)) return num
    const match = apiStockrooms.find(
      (s) => s.stockroomName.toLowerCase() === selectedStore.toLowerCase()
    )
    return match?.stockroomId
  }, [selectedStore, apiStockrooms])

  // Map table SortField to API sortBy parameter (matching SP_CENTRAL_DASHBOARD_API)
  const getSortByParam = (
    field: SortField
  ): 'TOTAL_TAGGED' | 'ISSUANCE' | 'AVAILABLE' | 'STOCKROOM' => {
    switch (field) {
      case 'totalAssets':
        return 'TOTAL_TAGGED'
      case 'totalOut':
        return 'ISSUANCE'
      case 'totalIn':
        return 'AVAILABLE'
      case 'storeName':
      default:
        return 'STOCKROOM'
    }
  }

  // Fetch Central Dashboard card summary & table records from API
  useEffect(() => {
    let mounted = true
    const controller = new AbortController()
    setIsLoading(true)

    const numericPageSize = rowsPerPage === 'all' ? 100 : rowsPerPage

    dashboardService
      .getCentralDashboard(
        {
          page: currentPage,
          pageSize: numericPageSize,
          sortBy: getSortByParam(sortField),
          sortDesc: sortOrder === 'desc',
          stockroomId: resolvedStockroomId,
          search: debouncedSearch.trim() || undefined
        },
        controller.signal
      )
      .then((res) => {
        if (!mounted) return
        setSummary(res.summary)
        setPagination(res.pagination)
        setTableRows(
          res.rows.map((r) => {
            const rowMove = extractMoveFromJson(r)
            return {
              id: String(r.stockroomId),
              storeCode: `SR-${r.stockroomId}`,
              storeName: r.stockroomName,
              location: r.stockroomName,
              keywords: r.stockroomName,
              totalAssets: r.totalTaggedAssets,
              totalOut: r.assetIssuance,
              totalIn: r.availableAssets,
              move: rowMove,
              lastMove: rowMove
            }
          })
        )
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return
        console.error('Failed to load central dashboard data from API', err)
      })
      .finally(() => {
        if (mounted) setIsLoading(false)
      })

    return () => {
      mounted = false
      controller.abort()
    }
  }, [
    currentPage,
    rowsPerPage,
    sortField,
    sortOrder,
    debouncedSearch,
    resolvedStockroomId,
    realtimeRefreshTick
  ])

  // Listen for real-time stockroom updates over WebSockets / SignalR
  useEffect(() => {
    let unsubscribeStockroom: (() => void) | undefined
    let unsubscribeScanned: (() => void) | undefined
    let unsubscribeRefreshed: (() => void) | undefined

    signalrService.connect().then(() => {
      // 1. Live Asset Scan (IN / OUT)
      unsubscribeScanned = signalrService.onAssetScanned((data) => {
        if (data.globalSummary) {
          setSummary({
            totalStockRooms: data.globalSummary.totalStockRooms,
            totalTaggedAssets: data.globalSummary.totalTaggedAssets,
            assetIssuance: data.globalSummary.assetIssuance,
            availableAssets: data.globalSummary.availableAssets
          })
        }

        const storeIdStr = String(data.stockroomId)
        const moveDirection: 'IN' | 'OUT' =
          extractMoveFromJson(data) ||
          extractMoveFromJson(data.asset) ||
          normalizeMove(data.asset?.move) ||
          'IN'

        setPromotedStoreId(storeIdStr)
        setPromotedMove(moveDirection)

        if (highlightTimerRef.current) {
          clearTimeout(highlightTimerRef.current)
        }
        highlightTimerRef.current = setTimeout(() => {
          setPromotedStoreId(null)
          setPromotedMove(null)
        }, 15000)

        setTableRows((prevRows) => {
          const numericPageSize = rowsPerPage === 'all' ? 100 : rowsPerPage
          const remaining = prevRows.filter((row) => row.id !== storeIdStr)
          const existing = prevRows.find((row) => row.id === storeIdStr)

          const updatedRow: StoreAssetRecord = {
            id: storeIdStr,
            storeCode: existing?.storeCode || `SR-${data.stockroomId}`,
            storeName: data.stockroomName || existing?.storeName || `Stockroom ${data.stockroomId}`,
            location: data.stockroomName || existing?.location || '',
            keywords: existing?.keywords || data.stockroomName,
            totalAssets: data.stockroomSummary?.totalTaggedAssets ?? existing?.totalAssets ?? 0,
            totalOut: data.stockroomSummary?.assetIssuance ?? existing?.totalOut ?? 0,
            totalIn: data.stockroomSummary?.availableAssets ?? existing?.totalIn ?? 0,
            move: moveDirection,
            lastMove: moveDirection
          }

          return [updatedRow, ...remaining].slice(0, numericPageSize)
        })
      })

      // 2. Live stockroom update (IN/OUT scan or count change)
      unsubscribeStockroom = signalrService.onStockroomUpdated((data) => {
        setSummary({
          totalStockRooms: data.globalSummary.totalStockRooms,
          totalTaggedAssets: data.globalSummary.totalTaggedAssets,
          assetIssuance: data.globalSummary.assetIssuance,
          availableAssets: data.globalSummary.availableAssets
        })

        const storeIdStr = String(data.stockroomId)

        setTableRows((prevRows) => {
          const numericPageSize = rowsPerPage === 'all' ? 100 : rowsPerPage
          const remaining = prevRows.filter((row) => row.id !== storeIdStr)
          const existing = prevRows.find((row) => row.id === storeIdStr)

          const moveDirection: 'IN' | 'OUT' =
            extractMoveFromJson(data, existing) ||
            (existing && typeof data.assetIssuance === 'number' && data.assetIssuance > existing.totalOut
              ? 'OUT'
              : 'IN')

          setPromotedStoreId(storeIdStr)
          setPromotedMove(moveDirection)

          if (highlightTimerRef.current) {
            clearTimeout(highlightTimerRef.current)
          }
          highlightTimerRef.current = setTimeout(() => {
            setPromotedStoreId(null)
            setPromotedMove(null)
          }, 15000)

          const updatedRow: StoreAssetRecord = {
            id: storeIdStr,
            storeCode: existing?.storeCode || `SR-${data.stockroomId}`,
            storeName: data.stockroomName,
            location: data.stockroomName,
            keywords: data.stockroomName,
            totalAssets: data.totalTaggedAssets,
            totalOut: data.assetIssuance,
            totalIn: data.availableAssets,
            move: moveDirection,
            lastMove: moveDirection
          }

          return [updatedRow, ...remaining].slice(0, numericPageSize)
        })
      })

      // 3. Live rollback / deletion / truncation reset detected
      unsubscribeRefreshed = signalrService.onDashboardRefreshed((data) => {
        if (data?.globalSummary) {
          setSummary({
            totalStockRooms: data.globalSummary.totalStockRooms,
            totalTaggedAssets: data.globalSummary.totalTaggedAssets,
            assetIssuance: data.globalSummary.assetIssuance,
            availableAssets: data.globalSummary.availableAssets
          })
        }
        setRealtimeRefreshTick((prev) => prev + 1)
      })
    })

    return () => {
      if (unsubscribeScanned) unsubscribeScanned()
      if (unsubscribeStockroom) unsubscribeStockroom()
      if (unsubscribeRefreshed) unsubscribeRefreshed()
    }
  }, [rowsPerPage])

  // Memoize stockroom options for dropdown
  const stockRoomOptions: StoreItem[] = useMemo(() => {
    const list = apiStockrooms.map((s) => ({
      id: String(s.stockroomId),
      storeCode: `SR-${s.stockroomId}`,
      name: s.stockroomName,
      location: s.stockroomName,
      keywords: s.stockroomName
    }))
    return isAdmin
      ? [{ id: 'all', storeCode: '', name: 'All Stockrooms', location: '' }, ...list]
      : list
  }, [apiStockrooms, isAdmin])

  // Clock timer
  useEffect(() => {
    const clockTimer = setInterval(() => {
      setCurrentTime(new Date())
    }, 1000)
    return () => clearInterval(clockTimer)
  }, [])

  const handleSortChange = (field: SortField) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortField(field)
      setSortOrder('desc')
    }
    setCurrentPage(1)
  }

  const handleStoreChange = (storeId: string) => {
    setSelectedStore(storeId)
    setCurrentPage(1)
  }

  const formatDateTime = (date: Date): string => {
    const datePart = date.toLocaleDateString('en-US', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    })
    const timePart = date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    })
    return `${datePart} • ${timePart}`
  }

  // 4 KPI Cards Grid
  const cards = [
    {
      id: 'stock-rooms',
      title: 'Total Stockroom',
      value: summary.totalStockRooms,
      icon: (
        <Building2
          className="w-7 h-7 sm:w-10 sm:h-10 text-[#1D63ED]/50 dark:text-[#60A5FA]/60"
          strokeWidth={1.8}
        />
      ),
      bgClass: 'bg-[#F0F6FF] dark:bg-[#132238]',
      borderClass: 'border-[#D8E6FC] dark:border-[#1E3A5F] hover:border-transparent',
      titleColor: 'text-[#1D63ED] dark:text-[#60A5FA]',
      waveColor: 'text-[#1D63ED] dark:text-[#60A5FA]'
    },
    {
      id: 'assets',
      title: 'Total Tagged Assets',
      value: summary.totalTaggedAssets,
      icon: (
        <Tag
          className="w-7 h-7 sm:w-10 sm:h-10 text-[#7C3AED]/50 dark:text-[#C084FC]/60"
          strokeWidth={1.8}
        />
      ),
      bgClass: 'bg-[#F7F3FF] dark:bg-[#231A36]',
      borderClass: 'border-[#E8DEFC] dark:border-[#3A245C] hover:border-transparent',
      titleColor: 'text-[#7C3AED] dark:text-[#C084FC]',
      waveColor: 'text-[#7C3AED] dark:text-[#C084FC]'
    },
    {
      id: 'outbound',
      title: 'Asset Issuance',
      value: summary.assetIssuance,
      icon: (
        <ArrowUpRight
          className="w-7 h-7 sm:w-10 sm:h-10 text-[#EA580C]/50 dark:text-[#FB923C]/60"
          strokeWidth={2}
        />
      ),
      bgClass: 'bg-[#FFF7ED] dark:bg-[#2E1A11]',
      borderClass: 'border-[#FFEDD5] dark:border-[#4B2818] hover:border-transparent',
      titleColor: 'text-[#EA580C] dark:text-[#FB923C]',
      waveColor: 'text-[#EA580C] dark:text-[#FB923C]'
    },
    {
      id: 'inbound',
      title: 'Available Assets',
      value: summary.availableAssets,
      icon: (
        <ArrowDownLeft
          className="w-7 h-7 sm:w-10 sm:h-10 text-[#059669]/50 dark:text-[#4ADE80]/60"
          strokeWidth={2}
        />
      ),
      bgClass: 'bg-[#F0FDF4] dark:bg-[#13281E]',
      borderClass: 'border-[#DCFCE7] dark:border-[#1E4432] hover:border-transparent',
      titleColor: 'text-[#059669] dark:text-[#4ADE80]',
      waveColor: 'text-[#059669] dark:text-[#4ADE80]'
    }
  ]

  return (
    <div className="w-full flex-1 flex flex-col space-y-2 sm:space-y-2.5">
      {/* Top Header Section & 4 KPI Cards: Sticky on desktop (lg+) below navbar */}
      <div
        ref={cardsRef}
        className="lg:sticky lg:top-14 lg:z-30 bg-white dark:bg-[#1C1C1C] flex flex-col space-y-2 sm:space-y-2.5 pb-2 -mt-0.5 sm:-mt-1 pt-0.5 transition-colors"
      >
        {/* Top Header Section */}
        <div className="flex flex-col min-[1100px]:flex-row min-[1100px]:items-center min-[1100px]:justify-between gap-2 sm:gap-2.5 pb-1.5 sm:pb-2 border-b border-[#EAE7DF]/60 dark:border-[#2C2C2C] shrink-0">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-[#171717] dark:text-[#EDEDED] tracking-tight whitespace-nowrap">
              Central Dashboard
            </h2>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap shrink-0 w-full min-[1100px]:w-auto">
            {/* Live / WebSocket Connection Status Pill */}
            <ConnectionStatusPill />

            {/* Time Pill */}
            <div className="h-8 flex items-center gap-1.5 px-2.5 sm:px-3 rounded-2xl border border-[#EAE7DF] dark:border-[#2C2C2C] bg-[#FAF9F6] dark:bg-[#202020] text-[11px] sm:text-xs font-medium text-[#171717] dark:text-[#EDEDED] tabular-nums">
              <Clock className="w-3.5 h-3.5 text-[#F5A23A] shrink-0" />
              <span className="truncate">{formatDateTime(currentTime)}</span>
            </div>

            {/* Stockroom Selection */}
            <StoreFilter
              currentUser={activeUser}
              selectedStore={selectedStore}
              onStoreChange={handleStoreChange}
              stores={stockRoomOptions}
              className="w-full sm:w-auto"
            />
          </div>
        </div>

        {/* 4 KPI Cards Grid (2x2 on mobile, 4-col on desktop) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3 shrink-0">
          {cards.map((card) => (
            <div
              key={card.id}
              className={`group relative overflow-hidden rounded-2xl p-3 sm:p-4 ${card.bgClass} border ${card.borderClass} hover:border-transparent hover:-translate-y-0.5 transition-all duration-300 select-none flex items-center justify-between min-h-[78px] sm:min-h-[96px] cursor-pointer`}
            >
              {/* Background Layer: Subtle Curved Wave Pattern */}
              <svg
                className={`absolute inset-0 w-full h-full pointer-events-none ${card.waveColor}`}
                viewBox="0 0 340 190"
                preserveAspectRatio="none"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M 175 0 C 225 45, 245 125, 165 190 L 340 190 L 340 0 Z"
                  fill="currentColor"
                  fillOpacity="0.05"
                />
                <path
                  d="M 230 0 C 275 45, 295 125, 235 190 L 340 190 L 340 0 Z"
                  fill="currentColor"
                  fillOpacity="0.04"
                />
                <circle
                  cx="300"
                  cy="35"
                  r="65"
                  fill="currentColor"
                  fillOpacity="0.03"
                />
              </svg>

              {/* Hover Shine Effect */}
              <div
                className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 ease-out bg-gradient-to-r from-transparent via-white/30 to-transparent pointer-events-none z-20"
                aria-hidden="true"
              />

              {/* Left: Title & Big Number */}
              <div className="relative z-10 flex flex-col justify-between space-y-0.5 sm:space-y-1 min-w-0">
                <span
                  className={`text-[11px] sm:text-[13px] font-semibold ${card.titleColor} truncate tracking-normal`}
                >
                  {card.title}
                </span>
                <div className="text-xl sm:text-[26px] font-bold text-[#171717] dark:text-[#EDEDED] tracking-tight">
                  <TickerNumber value={card.value} />
                </div>
              </div>

              {/* Right: Big Icon (No Background, No Border) */}
              <div className="relative z-10 shrink-0 pl-2 flex items-center justify-center">
                {card.icon}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Stores Assets Performance Table with clean separation space */}
      <div className="flex-1 flex flex-col mt-2 sm:mt-2.5">
        <StoreAssetsTable
          cardsBottomOffset={cardsBottomOffset}
          isServerSide={true}
          isLoading={isLoading}
          selectedStoreId={selectedStore}
          onClearStoreFilter={() => {
            setSelectedStore('all')
            setCurrentPage(1)
          }}
          onNavigateToStore={onNavigateToStore}
          storesData={tableRows}
          totalRecordsCount={pagination.totalRecords}
          totalPagesCount={pagination.totalPages}
          serverSearchQuery={searchQuery}
          onSearchChange={handleSearchChange}
          serverSortField={sortField}
          serverSortOrder={sortOrder}
          onSortChange={handleSortChange}
          serverRowsPerPage={rowsPerPage}
          onRowsPerPageChange={(size) => {
            setRowsPerPage(size)
            setCurrentPage(1)
          }}
          serverCurrentPage={currentPage}
          onPageChange={(p) => setCurrentPage(p)}
          promotedStoreId={promotedStoreId}
          promotedMove={promotedMove}
          isAdmin={isAdmin}
          className="w-full flex flex-col"
        />
      </div>
    </div>
  )
}
