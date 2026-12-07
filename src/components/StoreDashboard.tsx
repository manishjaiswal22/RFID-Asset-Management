import React, { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback } from 'react'
import {
  Clock,
  Building2,
  Tag,
  Laptop,
  Monitor,
  HardDrive,
  ArrowUpRight,
  ArrowDownLeft,
  FileText,
  Copy,
  Check,
  Search,
  FileSpreadsheet,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Radio,
  X,
  Layers,
  MapPin,
  Columns3
} from 'lucide-react'
import StoreFilter, { type StoreItem } from './StoreFilter'
import TickerNumber from './TickerNumber'
import { AssetDetailModal } from './AssetDetailModal'
import {
  downloadExcelExport,
  getStockroomExportFilterOptions
} from '../services/exportService'
import { extractMoveFromJson, normalizeMove } from '../utils/moveUtils'
import { TooltipTop, TooltipBottom } from './Tooltip'
import { Toast, type ToastNotification } from './Toast'
import ConnectionStatusPill from './ConnectionStatusPill'
import { ExportExcelModal } from './ExportExcelModal'
import { useDebounce } from '../utils/useDebounce'
import { dashboardService } from '../services/dashboardService'
import { authService } from '../services/authService'
import { signalrService } from '../services/signalrService'
import type { AuthUser } from '../types/auth'
import type { ApiStockroom } from '../types/stockroom'
import type {
  StockroomSummary,
  LatestAssetRead,
  StockroomPagination,
  StockroomMovementRow,
  StockroomAllAssetRow,
  StockroomAllAssetsSortBy,
  AssetDetail
} from '../types/stockroomDashboard'

type SortField =
  | 'movementDateTime'
  | 'assetTag'
  | 'serialNumber'
  | 'makeModel'
  | 'assetDescription'
  | 'move'
type SortOrder = 'asc' | 'desc'

interface StoreDashboardProps {
  currentUser?: AuthUser | null
  selectedStoreId?: string
  onStoreChange?: (storeId: string) => void
}

export const StoreDashboard: React.FC<StoreDashboardProps> = ({
  currentUser,
  selectedStoreId = 'all',
  onStoreChange
}) => {
  const activeUser = currentUser ?? authService.getUser()
  const isAdmin = (activeUser?.userType || '').toUpperCase() === 'ADMIN'

  const getInitialStore = () => {
    if (selectedStoreId && selectedStoreId !== 'all') {
      return selectedStoreId
    }
    if (activeUser?.stockroomId) {
      return String(activeUser.stockroomId)
    }
    return isAdmin ? 'all' : ''
  }

  const [selectedStore, setSelectedStore] = useState<string>(getInitialStore)
  const [apiStockrooms, setApiStockrooms] = useState<ApiStockroom[]>([])
  const [currentTime, setCurrentTime] = useState<Date>(() => new Date())

  const [summary, setSummary] = useState<StockroomSummary | null>(null)
  const [latestRead, setLatestRead] = useState<LatestAssetRead | null>(null)
  const [pagination, setPagination] = useState<StockroomPagination>({
    page: 1,
    pageSize: 10,
    totalRecords: 0,
    totalPages: 1
  })
  const [movementRows, setMovementRows] = useState<StockroomMovementRow[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [notification, setNotification] = useState<ToastNotification | null>(null)
  const [realtimeRefreshTick, setRealtimeRefreshTick] = useState<number>(0)
  const [isBlinking, setIsBlinking] = useState(false)
  const [blinkMove, setBlinkMove] = useState<'IN' | 'OUT' | null>(null)
  const [blinkSecondsLeft, setBlinkSecondsLeft] = useState(0)
  const prevAssetSignatureRef = useRef<string | null>(null)
  const blinkIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Table FLIP Animation & Row Promotion References
  const tbodyRef = useRef<HTMLTableSectionElement>(null)
  const prevRowPositionsRef = useRef<Map<string, number>>(new Map())
  const isInitialTableRender = useRef(true)
  const skipNextAnimationRef = useRef(false)
  const promotedRowKeyRef = useRef<string | null>(null)
  const [recentlyPromotedKey, setRecentlyPromotedKey] = useState<string | null>(null)
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const triggerBlink = useCallback((move?: string) => {
    const targetMove = (move || 'IN').trim().toUpperCase()
    if (targetMove !== 'IN' && targetMove !== 'OUT') return

    if (blinkIntervalRef.current) {
      clearInterval(blinkIntervalRef.current)
    }

    setBlinkMove(targetMove as 'IN' | 'OUT')
    setIsBlinking(true)
    setBlinkSecondsLeft(15)

    blinkIntervalRef.current = setInterval(() => {
      setBlinkSecondsLeft((prev) => {
        if (prev <= 1) {
          if (blinkIntervalRef.current) clearInterval(blinkIntervalRef.current)
          setIsBlinking(false)
          return 0
        }
        return prev - 1
      })
    }, 1000)
  }, [])

  // Cleanup blink timer and highlight timer on unmount
  useEffect(() => {
    return () => {
      if (blinkIntervalRef.current) {
        clearInterval(blinkIntervalRef.current)
      }
      if (highlightTimerRef.current) {
        clearTimeout(highlightTimerRef.current)
      }
    }
  }, [])

  const showNotification = useCallback(
    (type: 'success' | 'error' | 'warning' | 'info', message: string) => {
      setNotification({ type, message })
      setTimeout(() => {
        setNotification((prev) => (prev?.message === message ? null : prev))
      }, 4500)
    },
    []
  )

  // DataTable Filtering, Sorting & Pagination State
  const [activeTab, setActiveTab] = useState<'movements' | 'all-assets'>('movements')
  const [searchQuery, setSearchQuery] = useState('')
  // Debounce movement records table search by 300ms
  const debouncedSearch = useDebounce(searchQuery, 300)
  const [sortField, setSortField] = useState<SortField>('movementDateTime')
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc')
  const [rowsPerPage, setRowsPerPage] = useState<number | 'all'>(10)
  const [currentPage, setCurrentPage] = useState<number>(1)

  // All Tagged Assets Tab State
  const [allAssetsRows, setAllAssetsRows] = useState<StockroomAllAssetRow[]>([])
  const [allAssetsPagination, setAllAssetsPagination] = useState<StockroomPagination>({
    page: 1,
    pageSize: 10,
    totalRecords: 0,
    totalPages: 1
  })
  const [isLoadingAllAssets, setIsLoadingAllAssets] = useState(false)
  const [allAssetsSearch, setAllAssetsSearch] = useState('')
  const debouncedAllAssetsSearch = useDebounce(allAssetsSearch, 300)
  const [allAssetsSortField, setAllAssetsSortField] = useState<StockroomAllAssetsSortBy>('ASSET_TAG')
  const [allAssetsSortOrder, setAllAssetsSortOrder] = useState<SortOrder>('asc')
  const [allAssetsRowsPerPage, setAllAssetsRowsPerPage] = useState<number | 'all'>(10)
  const [allAssetsPage, setAllAssetsPage] = useState<number>(1)

  // Asset Detail Modal State
  const [isDetailOpen, setIsDetailOpen] = useState(false)
  const [isDetailLoading, setIsDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [selectedAssetDetail, setSelectedAssetDetail] = useState<AssetDetail | null>(null)
  const detailAbortRef = useRef<AbortController | null>(null)


  const cardsRef = useRef<HTMLDivElement>(null)
  const toolbarRef = useRef<HTMLDivElement>(null)
  const [cardsBottomOffset, setCardsBottomOffset] = useState<number>(200)
  const [toolbarHeight, setToolbarHeight] = useState<number>(44)

  // Measure exact bottom position of cards container when stuck below navbar
  useEffect(() => {
    const updateOffset = () => {
      if (cardsRef.current) {
        const headerEl = document.querySelector('header')
        const headerH = headerEl ? headerEl.offsetHeight : (window.innerWidth >= 640 ? 56 : 48)
        setCardsBottomOffset(headerH + cardsRef.current.offsetHeight)
      }
      if (toolbarRef.current) {
        setToolbarHeight(toolbarRef.current.offsetHeight)
      }
    }
    updateOffset()
    const ro = new ResizeObserver(updateOffset)
    if (cardsRef.current) ro.observe(cardsRef.current)
    if (toolbarRef.current) ro.observe(toolbarRef.current)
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

  // Fetch stockrooms for top dropdown
  useEffect(() => {
    let mounted = true
    dashboardService
      .getStockrooms()
      .then((data) => {
        if (mounted && data?.length) {
          setApiStockrooms(data)
          if (!isAdmin && (!selectedStore || selectedStore === 'all')) {
            const assigned = activeUser?.stockroomId
              ? String(activeUser.stockroomId)
              : String(data[0].stockroomId)
            setSelectedStore(assigned)
            onStoreChange?.(assigned)
          }
        }
      })
      .catch((err) => {
        console.warn('StoreDashboard: Could not fetch stockrooms from API', err)
      })

    return () => {
      mounted = false
    }
  }, [isAdmin, activeUser?.stockroomId, selectedStore, onStoreChange])

  // Keep selectedStore in sync with prop changes (e.g. when navigated from Central Dashboard)
  useEffect(() => {
    if (selectedStoreId && selectedStoreId !== selectedStore) {
      if (!isAdmin && selectedStoreId === 'all') {
        const assigned = activeUser?.stockroomId
          ? String(activeUser.stockroomId)
          : (apiStockrooms[0] ? String(apiStockrooms[0].stockroomId) : '')
        if (assigned && assigned !== selectedStore) {
          setSelectedStore(assigned)
        }
        return
      }
      setSelectedStore(selectedStoreId)
      setSummary(null)
      setCurrentPage(1)
    }
  }, [selectedStoreId, selectedStore, isAdmin, activeUser?.stockroomId, apiStockrooms])

  const handleStoreChange = (storeId: string) => {
    setSelectedStore(storeId)
    setSummary(null)
    setCurrentPage(1)
    onStoreChange?.(storeId)
  }

  // Clock interval
  useEffect(() => {
    const clockTimer = setInterval(() => {
      setCurrentTime(new Date())
    }, 1000)
    return () => clearInterval(clockTimer)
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

  // Resolve selected stockroom's display name for export filename
  const resolvedStockroomName = useMemo(() => {
    if (!selectedStore || selectedStore === 'all') return undefined
    const num = parseInt(selectedStore.replace(/^stock-/, ''), 10)
    if (!isNaN(num)) {
      const match = apiStockrooms.find((s) => s.stockroomId === num)
      return match?.stockroomName
    }
    const match = apiStockrooms.find(
      (s) => s.stockroomName.toLowerCase() === selectedStore.toLowerCase()
    )
    return match?.stockroomName
  }, [selectedStore, apiStockrooms])

  const handleOpenAssetDetail = useCallback(
    async (assetId: number) => {
      if (!assetId) return
      if (detailAbortRef.current) {
        detailAbortRef.current.abort()
      }
      const controller = new AbortController()
      detailAbortRef.current = controller

      setIsDetailOpen(true)
      setIsDetailLoading(true)
      setDetailError(null)
      setSelectedAssetDetail(null)

      try {
        const detail = await dashboardService.getAssetDetail(
          { assetId, stockroomId: resolvedStockroomId },
          controller.signal
        )
        if (!controller.signal.aborted) {
          setSelectedAssetDetail(detail)
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') return
        setDetailError(err?.message || 'Failed to load asset details.')
      } finally {
        if (!controller.signal.aborted) {
          setIsDetailLoading(false)
        }
      }
    },
    [resolvedStockroomId]
  )

  useEffect(() => {
    return () => {
      if (detailAbortRef.current) {
        detailAbortRef.current.abort()
      }
    }
  }, [])

  const handleAllAssetsSort = (field: StockroomAllAssetsSortBy) => {
    if (allAssetsSortField === field) {
      setAllAssetsSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setAllAssetsSortField(field)
      setAllAssetsSortOrder('asc')
    }
    setAllAssetsPage(1)
  }

  useEffect(() => {
    setAllAssetsPage(1)
  }, [debouncedAllAssetsSearch, resolvedStockroomId])

  // Fetch All Tagged Assets when activeTab === 'all-assets'
  useEffect(() => {
    if (activeTab !== 'all-assets') return
    const controller = new AbortController()
    let isMounted = true

    const loadAllAssets = async () => {
      setIsLoadingAllAssets(true)
      try {
        const pageSize = allAssetsRowsPerPage === 'all' ? 500 : allAssetsRowsPerPage
        const res = await dashboardService.getAllTaggedAssets(
          {
            stockroomId: resolvedStockroomId,
            search: debouncedAllAssetsSearch || undefined,
            page: allAssetsPage,
            pageSize,
            sortBy: allAssetsSortField,
            sortDesc: allAssetsSortOrder === 'desc'
          },
          controller.signal
        )
        if (!isMounted) return
        setAllAssetsRows(res.rows || [])
        if (res.pagination) {
          setAllAssetsPagination(res.pagination)
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') return
        if (isMounted) {
          showNotification('error', err?.message || 'Failed to load all tagged assets.')
        }
      } finally {
        if (isMounted) {
          setIsLoadingAllAssets(false)
        }
      }
    }

    loadAllAssets()

    return () => {
      isMounted = false
      controller.abort()
    }
  }, [
    activeTab,
    resolvedStockroomId,
    debouncedAllAssetsSearch,
    allAssetsPage,
    allAssetsRowsPerPage,
    allAssetsSortField,
    allAssetsSortOrder,
    showNotification
  ])

  // Map table SortField to API sortBy parameter (matching SP_CENTRAL_DASHBOARD_API)
  const getSortByParam = (
    field: SortField
  ): 'DATE_TIME' | 'ASSET_TAG' | 'SERIAL_NO' | 'MAKE_MODEL' | 'DESCRIPTION' | 'MOVE' => {
    switch (field) {
      case 'assetTag':
        return 'ASSET_TAG'
      case 'serialNumber':
        return 'SERIAL_NO'
      case 'makeModel':
        return 'MAKE_MODEL'
      case 'assetDescription':
        return 'DESCRIPTION'
      case 'move':
        return 'MOVE'
      case 'movementDateTime':
      default:
        return 'DATE_TIME'
    }
  }

  // Fetch stockroom dashboard data (cards, latest read, movements) from API
  useEffect(() => {
    let mounted = true
    const controller = new AbortController()
    setIsLoading(true)

    const numericPageSize = rowsPerPage === 'all' ? 100 : rowsPerPage

    dashboardService
      .getStockroomDashboard(
        {
          stockroomId: resolvedStockroomId,
          page: currentPage,
          pageSize: numericPageSize,
          search: debouncedSearch.trim() || undefined,
          sortBy: getSortByParam(sortField),
          sortDesc: sortOrder === 'desc'
        },
        controller.signal
      )
      .then((res) => {
        if (!mounted) return
        setSummary(res.summary)
        setLatestRead(res.latestAssetRead)
        setPagination(res.pagination)
        setMovementRows(res.rows)
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return
        console.error('Failed to load stockroom dashboard data from API', err)
      })
      .finally(() => {
        if (mounted) setIsLoading(false)
      })

    return () => {
      mounted = false
      controller.abort()
    }
  }, [
    resolvedStockroomId,
    currentPage,
    rowsPerPage,
    sortField,
    sortOrder,
    debouncedSearch,
    realtimeRefreshTick
  ])

  // Listen for real-time asset scans over WebSockets / SignalR
  useEffect(() => {
    let unsubscribeScanned: (() => void) | undefined
    let unsubscribeRefreshed: (() => void) | undefined

    signalrService.connect().then(() => {
      if (resolvedStockroomId) {
        signalrService.joinStockroom(resolvedStockroomId)
      }

      unsubscribeScanned = signalrService.onAssetScanned((data) => {
        // If a specific stockroom is selected and does not match, ignore
        if (resolvedStockroomId && data.stockroomId !== resolvedStockroomId) {
          return
        }

        // Extract move directly from payload (root move, asset.move, action, or status)
        const moveDirection: 'IN' | 'OUT' =
          extractMoveFromJson(data) ||
          extractMoveFromJson(data.asset) ||
          normalizeMove(data.asset?.move) ||
          'IN'

        // 1. Update the Hero Card (Latest Asset Read)
        setLatestRead({
          assetId: data.asset.assetId,
          assetTag: data.asset.assetTag,
          serialNumber: data.asset.serialNumber,
          makeModel: data.asset.makeModel,
          assetType: data.asset.assetType || '',
          subAssetType: data.asset.subAssetType || '',
          assetDescription: data.asset.assetDescription,
          stockroomName: data.stockroomName,
          assetState: data.asset.assetState || '',
          serviceRequest: data.asset.serviceRequest || '',
          rfidEpc: data.asset.rfidEpc,
          move: moveDirection,
          movementDateTime: data.asset.movementDateTime
        })

        // Always trigger 15s ambient shadow glow when a new WebSocket patch is received
        triggerBlink(moveDirection)

        // 2. Update KPI Summary counters
        setSummary((prev) => {
          if (!prev) return null
          if (!resolvedStockroomId && data.globalSummary) {
            return {
              ...prev,
              totalTaggedAssets: data.globalSummary.totalTaggedAssets,
              assetIssuance: data.globalSummary.assetIssuance,
              availableAssets: data.globalSummary.availableAssets
            }
          }
          return {
            ...prev,
            totalTaggedAssets: data.stockroomSummary.totalTaggedAssets,
            assetIssuance: data.stockroomSummary.assetIssuance,
            availableAssets: data.stockroomSummary.availableAssets
          }
        })

        // 3. Prepend to Movement Rows at Row 1 and trigger FLIP slide-up animation
        const rowIdentifier =
          data.asset.rfidEpc || data.asset.assetTag || String(data.asset.assetId)

        promotedRowKeyRef.current = rowIdentifier
        setRecentlyPromotedKey(rowIdentifier)

        if (highlightTimerRef.current) {
          clearTimeout(highlightTimerRef.current)
        }
        highlightTimerRef.current = setTimeout(() => {
          setRecentlyPromotedKey(null)
        }, 4500)

        setMovementRows((prevRows) => {
          const numericPageSize = rowsPerPage === 'all' ? 100 : rowsPerPage
          const remaining = prevRows.filter((r) => {
            const rKey = r.rfidEpc || r.assetTag || String(r.assetId)
            return rKey !== rowIdentifier
          })

          const newRow: StockroomMovementRow = {
            assetId: data.asset.assetId,
            movementDateTime: data.asset.movementDateTime,
            assetTag: data.asset.assetTag,
            serialNumber: data.asset.serialNumber,
            makeModel: data.asset.makeModel,
            assetDescription: data.asset.assetDescription,
            assetType: data.asset.assetType || '',
            subAssetType: data.asset.subAssetType || '',
            assetState: data.asset.assetState || '',
            rfidEpc: data.asset.rfidEpc,
            move: moveDirection
          }

          return [newRow, ...remaining].slice(0, numericPageSize)
        })

        // Update pagination totals without a disruptive immediate HTTP fetch that would wipe out the prepended row
        setPagination((prev) =>
          prev
            ? {
                ...prev,
                totalRecords: prev.totalRecords + 1
              }
            : prev
        )
      })

      // 4. On Undo / Rollback event: refresh data automatically
      unsubscribeRefreshed = signalrService.onDashboardRefreshed(() => {
        setRealtimeRefreshTick((prev) => prev + 1)
      })
    })

    return () => {
      if (unsubscribeScanned) unsubscribeScanned()
      if (unsubscribeRefreshed) unsubscribeRefreshed()
      if (resolvedStockroomId) {
        signalrService.leaveStockroom(resolvedStockroomId)
      }
    }
  }, [resolvedStockroomId, rowsPerPage, triggerBlink])

  // Only trigger shadow effect when data actually changes (never on initial page load)
  useEffect(() => {
    if (!latestRead || !latestRead.move) {
      return
    }

    const currentSignature = `${latestRead.rfidEpc || ''}_${latestRead.assetTag || ''}_${latestRead.movementDateTime || ''}_${latestRead.move || ''}`

    if (prevAssetSignatureRef.current === null) {
      // First initial load: save current signature, do not trigger shadow effect
      prevAssetSignatureRef.current = currentSignature
      return
    }

    if (prevAssetSignatureRef.current !== currentSignature) {
      // Data actually changed: update signature and trigger 15-second ambient shadow glow
      prevAssetSignatureRef.current = currentSignature
      triggerBlink(latestRead.move)
    }
  }, [latestRead, triggerBlink])

  // Options for StoreFilter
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

  // Current selected stockroom name for display
  const currentStockroomName = useMemo(() => {
    const summaryName = summary?.stockroomName
    if (selectedStore === 'all') {
      return summaryName || (isAdmin ? 'All Stockrooms' : 'Stockroom')
    }
    const found = stockRoomOptions.find(
      (s) =>
        s.id === selectedStore ||
        s.id === `stock-${selectedStore}` ||
        `stock-${s.id}` === selectedStore ||
        s.name.toLowerCase() === selectedStore.toLowerCase()
    )
    if (found) return found.name
    if (summaryName) return summaryName
    return isLoading ? 'Loading...' : 'Select Stockroom'
  }, [selectedStore, stockRoomOptions, summary, isLoading, isAdmin])

  // Skip table slide animation when changing page, sorting, filter or store
  useEffect(() => {
    skipNextAnimationRef.current = true
  }, [currentPage, sortField, sortOrder, debouncedSearch, selectedStore, rowsPerPage])

  // FLIP (First, Last, Invert, Play) animation for table rows sliding to top
  useLayoutEffect(() => {
    const tbody = tbodyRef.current
    if (!tbody) return

    const rows = Array.from(
      tbody.querySelectorAll<HTMLTableRowElement>('tr[data-row-key]')
    )

    // On first mount or when sorting/filtering/paging, record positions without animation
    if (isInitialTableRender.current || skipNextAnimationRef.current) {
      isInitialTableRender.current = false
      skipNextAnimationRef.current = false
      prevRowPositionsRef.current.clear()
      rows.forEach((tr) => {
        const key = tr.getAttribute('data-row-key')
        if (key) {
          prevRowPositionsRef.current.set(key, tr.getBoundingClientRect().top)
        }
      })
      return
    }

    const prevPositions = prevRowPositionsRef.current
    const animations: {
      tr: HTMLTableRowElement
      deltaY: number
      isPromoted: boolean
    }[] = []

    rows.forEach((tr) => {
      const key = tr.getAttribute('data-row-key')
      if (!key) return

      const newTop = tr.getBoundingClientRect().top
      const oldTop = prevPositions.get(key)

      if (oldTop !== undefined) {
        const deltaY = oldTop - newTop
        if (Math.abs(deltaY) > 1) {
          const isPromoted = deltaY > 0 && tr.getAttribute('data-row-index') === '0'
          animations.push({ tr, deltaY, isPromoted })
        }
      } else {
        // Brand new row appearing at the top (e.g. from websocket patch for an asset not previously on page)
        if (tr.getAttribute('data-row-index') === '0') {
          const rowHeight = tr.getBoundingClientRect().height || 42
          animations.push({ tr, deltaY: -rowHeight, isPromoted: true })
        }
      }
    })

    // Save current positions for next render
    prevRowPositionsRef.current.clear()
    rows.forEach((tr) => {
      const key = tr.getAttribute('data-row-key')
      if (key) {
        prevRowPositionsRef.current.set(key, tr.getBoundingClientRect().top)
      }
    })

    if (animations.length === 0) return

    // 1. INVERT: Apply inverted translate immediately (before next paint)
    animations.forEach(({ tr, deltaY, isPromoted }) => {
      tr.style.transform = `translateY(${deltaY}px)`
      tr.style.transition = 'none'
      if (isPromoted) {
        tr.style.position = 'relative'
        tr.style.zIndex = '30'
        tr.classList.add('row-sliding-promoted')
      } else {
        tr.style.position = 'relative'
        tr.style.zIndex = '1'
      }
    })

    // Force synchronous layout reflow so the browser commits the inverted positions
    void tbody.offsetHeight

    // 2. PLAY: Animate smoothly to natural position (translateY(0))
    const rafId = requestAnimationFrame(() => {
      animations.forEach(({ tr, isPromoted }) => {
        if (isPromoted) {
          // Smooth floating slide-up with spring ease
          tr.style.transition =
            'transform 650ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 650ms ease'
        } else {
          // Displaced rows slide down smoothly
          tr.style.transition = 'transform 550ms cubic-bezier(0.16, 1, 0.3, 1)'
        }
        tr.style.transform = 'translateY(0px)'
      })
    })

    // 3. CLEAN UP: Clean up inline styles after transition completes
    const cleanupTimer = setTimeout(() => {
      animations.forEach(({ tr }) => {
        tr.style.transform = ''
        tr.style.transition = ''
        tr.style.position = ''
        tr.style.zIndex = ''
        tr.classList.remove('row-sliding-promoted')
      })
    }, 700)

    return () => {
      cancelAnimationFrame(rafId)
      clearTimeout(cleanupTimer)
    }
  }, [movementRows])

  const kpiCards = [
    {
      id: 'stockroom',
      title: 'Stockroom',
      isText: true,
      textValue: summary?.stockroomName || currentStockroomName,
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
      value: summary?.totalTaggedAssets ?? 0,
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
      value: summary?.assetIssuance ?? 0,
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
      value: summary?.availableAssets ?? 0,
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

  // Currently inspected asset for Latest Asset Read Card (always the latest RFID read)
  const activeAsset = latestRead

  const activeStockroomName =
    activeAsset?.stockroomName || summary?.stockroomName || currentStockroomName
  const activeServiceRequest = activeAsset?.serviceRequest || '-'

  const getAssetStateBadge = (state?: string) => {
    const s = (state || 'InStock').toLowerCase()
    if (s.includes('retire')) {
      return 'bg-[#FFF1F2] dark:bg-[#4C0519]/40 text-[#E11D48] dark:text-[#FB7185] border border-[#FFE4E6] dark:border-[#881337]'
    }
    if (s.includes('stock') || s.includes('avail')) {
      return 'bg-[#ECFDF5] dark:bg-[#064E3B]/40 text-[#059669] dark:text-[#34D399] border border-[#A7F3D0] dark:border-[#059669]'
    }
    if (s.includes('use') || s.includes('assign') || s.includes('alloc')) {
      return 'bg-[#EFF6FF] dark:bg-[#1E3A8A]/40 text-[#1D63ED] dark:text-[#60A5FA] border border-[#BFDBFE] dark:border-[#1D4ED8]'
    }
    if (s.includes('repair') || s.includes('damag') || s.includes('fault')) {
      return 'bg-[#FEF2F2] dark:bg-[#451A1A]/40 text-[#DC2626] dark:text-[#F87171] border border-[#FECACA] dark:border-[#DC2626]'
    }
    return 'bg-[#F1F5F9] dark:bg-[#334155]/40 text-[#475569] dark:text-[#CBD5E1] border border-[#E2E8F0] dark:border-[#475569]'
  }

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortOrder('desc')
    }
    setCurrentPage(1)
  }

  // Pagination calculations (tab-aware)
  const isMovementsTab = activeTab === 'movements'
  const totalRecords = isMovementsTab ? pagination.totalRecords : allAssetsPagination.totalRecords
  const hasData = isMovementsTab
    ? pagination.totalRecords > 0 || movementRows.length > 0
    : allAssetsPagination.totalRecords > 0 ||
      allAssetsRows.length > 0 ||
      (summary?.totalTaggedAssets ?? 0) > 0
  const activeRowsPerPage = isMovementsTab ? rowsPerPage : allAssetsRowsPerPage
  const isAll = activeRowsPerPage === 'all'
  const effectiveLimit = isAll ? Math.max(totalRecords, 1) : activeRowsPerPage
  const totalPages = isMovementsTab ? pagination.totalPages : allAssetsPagination.totalPages
  const activePage = isMovementsTab ? currentPage : allAssetsPage
  const setActivePage = (updater: number | ((p: number) => number)) => {
    if (isMovementsTab) {
      setCurrentPage(updater)
    } else {
      setAllAssetsPage(updater)
    }
  }
  const activeRowsCount = isMovementsTab ? movementRows.length : allAssetsRows.length
  const startIndex = isAll ? 0 : (activePage - 1) * effectiveLimit
  const displayStart = totalRecords === 0 ? 0 : startIndex + 1
  const displayEnd = isAll
    ? totalRecords
    : Math.min(startIndex + activeRowsCount, totalRecords)

  // Live movement counts for footer (Total IN and Total OUT)
  const movementTotals = useMemo(() => {
    const inCount = movementRows.filter((m) => m.move === 'IN').length
    const outCount = movementRows.filter((m) => m.move === 'OUT').length
    return { inCount, outCount }
  }, [movementRows])

  // Helper to generate numbered page array (e.g. [1, 2, 3, 4, 5] or [1, 2, 3, '...', 10])
  const getPageNumbers = () => {
    if (isAll || totalPages <= 1) return [1]
    const pages: (number | string)[] = []
    if (totalPages <= 5) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i)
      }
    } else {
      if (activePage <= 3) {
        pages.push(1, 2, 3, 4, '...', totalPages)
      } else if (activePage >= totalPages - 2) {
        pages.push(
          1,
          '...',
          totalPages - 3,
          totalPages - 2,
          totalPages - 1,
          totalPages
        )
      } else {
        pages.push(
          1,
          '...',
          activePage - 1,
          activePage,
          activePage + 1,
          '...',
          totalPages
        )
      }
    }
    return pages
  }

const MOVEMENT_TABLE_COLUMNS = [
  { key: 'assetTag', label: 'Asset Tag', exportCols: ['Asset Tag'], defaultVisible: true },
  { key: 'serialNumber', label: 'Serial No', exportCols: ['Serial No'], defaultVisible: true },
  { key: 'makeModel', label: 'Make / Model', exportCols: ['Make / Model'], defaultVisible: true },
  { key: 'assetDescription', label: 'Asset Description', exportCols: ['Asset Description'], defaultVisible: true },
  { key: 'stateSubstate', label: 'State & Substate', exportCols: ['State', 'Substate'], defaultVisible: true },
  { key: 'move', label: 'Move', exportCols: ['Move'], defaultVisible: true },
  { key: 'movementDateTime', label: 'Date-Time', exportCols: ['Date Time'], defaultVisible: true },
  { key: 'rfidEpc', label: 'RFID EPC', exportCols: ['RFID EPC'], defaultVisible: false },
  { key: 'assetType', label: 'Asset Type', exportCols: [], defaultVisible: false },
  { key: 'subAssetType', label: 'Sub Asset Type', exportCols: [], defaultVisible: false }
] as const

const ALL_ASSET_TABLE_COLUMNS = [
  { key: 'assetTag', label: 'Asset Tag', exportCols: ['Asset Tag'], defaultVisible: true },
  { key: 'serialNumber', label: 'Serial No', exportCols: ['Serial No'], defaultVisible: true },
  { key: 'makeModel', label: 'Make / Model', exportCols: ['Make / Model'], defaultVisible: true },
  { key: 'stateSubstate', label: 'State & Substate', exportCols: ['State', 'Substate'], defaultVisible: true },
  { key: 'assetLocation', label: 'Location', exportCols: ['Location'], defaultVisible: true },
  { key: 'assignedTo', label: 'Assigned To', exportCols: ['Assigned To'], defaultVisible: false },
  { key: 'assetDescription', label: 'Asset Description', exportCols: ['Asset Description'], defaultVisible: false },
  { key: 'assetType', label: 'Asset Type', exportCols: ['Asset Type'], defaultVisible: false },
  { key: 'subAssetType', label: 'Sub Asset Type', exportCols: ['Sub Asset Type'], defaultVisible: false },
  { key: 'assetRegion', label: 'Region', exportCols: ['Region'], defaultVisible: false },
  { key: 'stockroomName', label: 'Stockroom', exportCols: ['Stockroom'], defaultVisible: false },
  { key: 'rfidEpc', label: 'RFID EPC', exportCols: ['RFID EPC'], defaultVisible: false },
  { key: 'taggedDate', label: 'Tagged Date', exportCols: ['Tagged Date'], defaultVisible: false },
  { key: 'serviceRequest', label: 'Service Request', exportCols: [], defaultVisible: false }
] as const

  // Export to Excel (.xlsx) via backend API (status=2)
  const [isExportingExcel, setIsExportingExcel] = useState(false)
  const [exportProgress, setExportProgress] = useState(0)
  const [isExportFiltersOpen, setIsExportFiltersOpen] = useState(false)
  const [exportMoveFilter, setExportMoveFilter] = useState<'' | 'IN' | 'OUT'>('')
  const [exportFromDate, setExportFromDate] = useState('')
  const [exportToDate, setExportToDate] = useState('')
  const [enableTimeFilter, setEnableTimeFilter] = useState(false)
  const [exportFromTime, setExportFromTime] = useState('09:00')
  const [exportToTime, setExportToTime] = useState('18:00')
  const [exportStateFilter, setExportStateFilter] = useState('')
  const [exportSubstateFilter, setExportSubstateFilter] = useState('')
  const [exportFilterOptions, setExportFilterOptions] = useState<{
    states: string[]
    substates: string[]
  }>({ states: [], substates: [] })
  const exportFiltersRef = useRef<HTMLDivElement | null>(null)

  // Visible Table Columns (Point 4) & Synced Export Columns (Point 5)
  const [visibleMovementCols, setVisibleMovementCols] = useState<string[]>(() =>
    MOVEMENT_TABLE_COLUMNS.filter((c) => c.defaultVisible).map((c) => c.key)
  )
  const [visibleAllAssetCols, setVisibleAllAssetCols] = useState<string[]>(() =>
    ALL_ASSET_TABLE_COLUMNS.filter((c) => c.defaultVisible).map((c) => c.key)
  )
  const [isFieldPickerOpen, setIsFieldPickerOpen] = useState(false)
  const fieldPickerRef = useRef<HTMLDivElement | null>(null)

  const activeTabColumnDefs = isMovementsTab ? MOVEMENT_TABLE_COLUMNS : ALL_ASSET_TABLE_COLUMNS
  const activeVisibleCols = isMovementsTab ? visibleMovementCols : visibleAllAssetCols

  const availableExportColumns = useMemo(
    () => activeTabColumnDefs.flatMap((c) => [...c.exportCols]),
    [activeTabColumnDefs]
  )

  const visibleExportColumns = useMemo(
    () =>
      activeTabColumnDefs
        .filter((c) => activeVisibleCols.includes(c.key))
        .flatMap((c) => [...c.exportCols]),
    [activeTabColumnDefs, activeVisibleCols]
  )

  const [selectedExportColumns, setSelectedExportColumns] = useState<string[]>(visibleExportColumns)

  useEffect(() => {
    setSelectedExportColumns(visibleExportColumns)
  }, [visibleExportColumns, isExportFiltersOpen])

  useEffect(() => {
    if (!isFieldPickerOpen) return
    const handleOutside = (e: MouseEvent) => {
      if (fieldPickerRef.current && !fieldPickerRef.current.contains(e.target as Node)) {
        setIsFieldPickerOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [isFieldPickerOpen])

  const toggleVisibleCol = (key: string) => {
    const setter = isMovementsTab ? setVisibleMovementCols : setVisibleAllAssetCols
    setter((prev) => {
      if (prev.includes(key)) {
        return prev.length > 1 ? prev.filter((k) => k !== key) : prev
      }
      return [...prev, key]
    })
  }

  const resetVisibleCols = () => {
    if (isMovementsTab) {
      setVisibleMovementCols(MOVEMENT_TABLE_COLUMNS.filter((c) => c.defaultVisible).map((c) => c.key))
    } else {
      setVisibleAllAssetCols(ALL_ASSET_TABLE_COLUMNS.filter((c) => c.defaultVisible).map((c) => c.key))
    }
  }

  const toggleExportColumn = (col: string) => {
    setSelectedExportColumns((prev) => {
      if (prev.includes(col)) {
        return prev.length > 1 ? prev.filter((c) => c !== col) : prev
      }
      return [...prev, col]
    })
  }

  const activeExportFilterCount =
    (isMovementsTab && exportMoveFilter ? 1 : 0) +
    (exportFromDate ? 1 : 0) +
    (exportToDate ? 1 : 0) +
    (enableTimeFilter && (exportFromTime || exportToTime) ? 1 : 0) +
    (exportStateFilter ? 1 : 0) +
    (exportSubstateFilter ? 1 : 0)

  const resetExportFilters = () => {
    setExportMoveFilter('')
    setExportFromDate('')
    setExportToDate('')
    setEnableTimeFilter(false)
    setExportFromTime('09:00')
    setExportToTime('18:00')
    setExportStateFilter('')
    setExportSubstateFilter('')
  }

  useEffect(() => {
    let mounted = true
    const targetStockroomId =
      isAdmin && selectedStore && selectedStore !== 'all' ? resolvedStockroomId : undefined
    getStockroomExportFilterOptions(targetStockroomId)
      .then((opts) => {
        if (mounted) setExportFilterOptions(opts)
      })
      .catch(() => {})
    return () => {
      mounted = false
    }
  }, [isAdmin, selectedStore, resolvedStockroomId])

  const handleExportExcel = async () => {
    if (!hasData) return
    setIsExportFiltersOpen(false)
    setIsExportingExcel(true)
    setExportProgress(10)
    try {
      // - Admin + "All Stockrooms" → undefined (exports all)
      // - Admin + specific stockroom → resolvedStockroomId
      // - Normal stockroom user → undefined (backend resolves assigned stockroom_id from JWT)
      const targetStockroomId =
        isAdmin && selectedStore && selectedStore !== 'all' ? resolvedStockroomId : undefined

      await downloadExcelExport(
        2,
        targetStockroomId,
        (percent) => {
          setExportProgress(percent)
        },
        resolvedStockroomName,
        {
          exportScope: activeTab,
          move: isMovementsTab ? exportMoveFilter || undefined : undefined,
          fromDate: exportFromDate || undefined,
          toDate: exportToDate || undefined,
          fromTime: enableTimeFilter && exportFromTime ? exportFromTime : undefined,
          toTime: enableTimeFilter && exportToTime ? exportToTime : undefined,
          assetState: exportStateFilter || undefined,
          substate: exportSubstateFilter || undefined,
          sortBy: isMovementsTab ? getSortByParam(sortField) : allAssetsSortField,
          sortDesc: (isMovementsTab ? sortOrder : allAssetsSortOrder) === 'desc',
          columns: selectedExportColumns
        }
      )
      showNotification(
        'success',
        `${isMovementsTab ? 'Asset Movements' : 'All Tagged Assets'} exported to Excel successfully!`
      )
    } catch (err: any) {
      console.warn('StoreDashboard: backend Excel export failed', err)
      showNotification('error', err.message || 'Failed to export Excel file.')
    } finally {
      setTimeout(() => {
        setIsExportingExcel(false)
        setExportProgress(0)
      }, 500)
    }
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

  const formatMovementDateTime = (dt?: string) => {
    if (!dt) return { dateStr: '-', timeStr: '-' }
    const clean = dt.replace('T', ' ')
    const parts = clean.split(' ')
    const dateStr = parts[0] || '-'
    const timeStr = parts[1] ? parts[1].split('.')[0] : '-'
    return { dateStr, timeStr }
  }

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text)
    setCopiedKey(key)
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev))
    }, 1800)
  }

  // Choose icon based on assetType and makeModel
  const getDeviceIcon = (type?: string, model: string = '') => {
    const lower = ((type || '') + ' ' + model).toLowerCase()
    if (lower.includes('wyse') || lower.includes('client')) {
      return (
        <HardDrive className="w-5 h-5 text-[#1D63ED] dark:text-[#60A5FA]" />
      )
    }
    if (lower.includes('laptop') || lower.includes('chromebook')) {
      return <Laptop className="w-5 h-5 text-[#1D63ED] dark:text-[#60A5FA]" />
    }
    if (
      lower.includes('desktop') ||
      lower.includes('pc') ||
      lower.includes('box')
    ) {
      return <Monitor className="w-5 h-5 text-[#1D63ED] dark:text-[#60A5FA]" />
    }
    return <Tag className="w-5 h-5 text-[#1D63ED] dark:text-[#60A5FA]" />
  }

  return (
    <div className="w-full flex-1 flex flex-col space-y-2.5 sm:space-y-3 select-none">
      {/* Toast Notification */}
      <Toast notification={notification} onClose={() => setNotification(null)} />

      {/* Top Header Section & 4 KPI Cards: Sticky on desktop (lg+) below navbar */}
      <div
        ref={cardsRef}
        className="lg:sticky lg:top-14 lg:z-30 bg-white dark:bg-[#1C1C1C] flex flex-col space-y-2.5 sm:space-y-3 pb-2 -mt-0.5 sm:-mt-1 pt-0.5 transition-colors"
      >
        {/* Top Header Section (Live Pill, Time Pill, Stockroom Filter) */}
        <div className="flex flex-col min-[1100px]:flex-row min-[1100px]:items-center min-[1100px]:justify-between gap-2 sm:gap-2.5 pb-1.5 sm:pb-2 border-b border-[#EAE7DF]/60 dark:border-[#2C2C2C] shrink-0">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-[#171717] dark:text-[#EDEDED] tracking-tight whitespace-nowrap">
              Stockroom Dashboard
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
          {kpiCards.map((card) => (
            <div
              key={card.id}
              className={`group relative overflow-hidden rounded-2xl p-2.5 sm:p-3.5 ${card.bgClass} border ${card.borderClass} hover:border-transparent hover:-translate-y-0.5 transition-all duration-300 select-none flex items-center justify-between min-h-[76px] sm:min-h-[88px] cursor-pointer`}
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

              {/* Left: Title & Value/Text */}
              <div className="relative z-10 flex flex-col justify-between space-y-0.5 sm:space-y-1 min-w-0 pr-1">
                <span
                  className={`text-xs sm:text-[13px] font-semibold ${card.titleColor} truncate tracking-normal`}
                >
                  {card.title}
                </span>
                {card.isText ? (
                  <div
                    className="text-[11px] sm:text-[13px] lg:text-sm font-bold text-[#171717] dark:text-[#EDEDED] tracking-tight line-clamp-2 leading-snug break-words"
                    title={card.textValue}
                  >
                    {card.textValue}
                  </div>
                ) : (
                  <div className="text-xl sm:text-[26px] font-bold text-[#171717] dark:text-[#EDEDED] tracking-tight">
                    <TickerNumber value={card.value || 0} />
                  </div>
                )}
              </div>

              {/* Right: Big Icon (No Background, No Border) */}
              <div className="relative z-10 shrink-0 pl-2 flex items-center justify-center">
                {card.icon}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Main Content Area: Latest Asset Read (Full Width) + Movements Table Below */}
      <div className="w-full flex flex-col space-y-3 sm:space-y-3.5">
        {/* Full Width Dedicated Container: Latest Asset Read Card */}
        <div
          className={`w-full bg-white dark:bg-[#1E1E1E] rounded-2xl border border-[#EAE7DF] dark:border-[#2C2C2C] p-3 sm:p-4 flex flex-col shadow-2xs transition-shadow duration-500 ${
            isBlinking && blinkMove === 'IN'
              ? 'animate-shadow-blink-green'
              : isBlinking && blinkMove === 'OUT'
              ? 'animate-shadow-blink-red'
              : ''
          }`}
        >
          {/* Card Header */}
          <div className="flex items-center justify-between pb-2 border-b border-[#EAE7DF]/70 dark:border-[#2C2C2C] shrink-0">
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  isBlinking
                    ? blinkMove === 'OUT'
                      ? 'bg-[#EF4444]'
                      : 'bg-[#10B981]'
                    : activeAsset?.move === 'OUT'
                    ? 'bg-[#EF4444]'
                    : 'bg-[#10B981]'
                } animate-ping`}
              />
              <h3 className="text-xs sm:text-sm font-bold text-[#171717] dark:text-[#EDEDED]">
                Latest Asset Read
              </h3>
            </div>
            <div className="flex items-center gap-2">
              {isBlinking && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide uppercase transition-all ${
                    blinkMove === 'OUT'
                      ? 'bg-[#FEF2F2] dark:bg-[#451A1A] text-[#DC2626] dark:text-[#F87171] border border-[#FECACA] dark:border-[#7F1D1D]'
                      : 'bg-[#ECFDF5] dark:bg-[#064E3B] text-[#059669] dark:text-[#34D399] border border-[#A7F3D0] dark:border-[#047857]'
                  }`}
                >
                  {blinkMove} Alert • {blinkSecondsLeft}s
                </span>
              )}
              <span className="text-[10.5px] text-[#99958D] dark:text-[#888888] font-medium">
                Read on EPC detection
              </span>
            </div>
          </div>

          {/* Unified, Well-Organized Asset Details Grid */}
          {!activeAsset ? (
            <div className="py-8 text-center text-xs text-[#99958D]">
              <p className="font-medium">
                No recent RFID asset reads recorded for this stockroom.
              </p>
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3.5">
              {/* Tile 1: Device Identity, IDs & Hardware Identifiers */}
              <div className="p-2.5 sm:p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#242424] border border-[#EAE7DF]/80 dark:border-[#2F2F2F] transition-all hover:border-[#00a8e7]/30 flex flex-col justify-between">
                {/* Header row: Device icon, Make/Model, Asset ID, Type, Move */}
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#1A1A1A] border border-[#EAE7DF] dark:border-[#333333] flex items-center justify-center shrink-0 shadow-2xs">
                      {getDeviceIcon(activeAsset.assetType, activeAsset.makeModel)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h4
                          className="font-bold text-[#171717] dark:text-[#EDEDED] text-xs sm:text-[13px] leading-snug truncate"
                          title={activeAsset.makeModel}
                        >
                          {activeAsset.makeModel}
                        </h4>
                        {activeAsset.assetId && (
                          <button
                            type="button"
                            onClick={() => handleOpenAssetDetail(activeAsset.assetId)}
                            className="px-1.5 py-0.5 rounded-md bg-white dark:bg-[#1C1C1C] border border-[#EAE7DF] dark:border-[#333] text-[9.5px] font-mono font-semibold text-[#1D63ED] dark:text-[#60A5FA] hover:border-[#1D63ED]/50 hover:bg-[#F0F6FF] dark:hover:bg-[#132238] transition-colors cursor-pointer"
                            title="View full asset details"
                          >
                            ID #{activeAsset.assetId}
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1 text-[10px] sm:text-[10.5px] font-medium text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                        <span className="font-semibold text-[#171717] dark:text-[#D1D5DB]">
                          {activeAsset.assetType}
                        </span>
                        {activeAsset.subAssetType && activeAsset.subAssetType !== activeAsset.assetType && (
                          <>
                            <span>•</span>
                            <span>{activeAsset.subAssetType}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Move Status Badge - OUT is RED, IN is GREEN */}
                  <div className="shrink-0">
                    <TooltipTop content="Click to replay 15s blink alert">
                      <button
                        type="button"
                        onClick={() => triggerBlink(activeAsset.move)}
                        className={`px-2.5 py-0.5 rounded-lg text-xs font-extrabold tracking-wider shrink-0 shadow-xs inline-flex items-center gap-1 cursor-pointer transition-transform active:scale-95 ${
                          activeAsset.move === 'OUT'
                            ? 'bg-[#DC2626] text-white shadow-2xs hover:bg-[#B91C1C]'
                            : 'bg-[#059669] text-white shadow-2xs hover:bg-[#047857]'
                        }`}
                        title="Click to replay 15s blink alert"
                      >
                        {activeAsset.move === 'OUT' ? (
                          <ArrowUpRight className="w-3.5 h-3.5 stroke-[3]" />
                        ) : (
                          <ArrowDownLeft className="w-3.5 h-3.5 stroke-[3]" />
                        )}
                        <span>{activeAsset.move}</span>
                      </button>
                    </TooltipTop>
                  </div>
                </div>

                {/* 4 Key Identifier Badges: Asset Tag, Serial Number, RFID EPC, Asset Description */}
                <div className="mt-2.5 pt-2 border-t border-[#EAE7DF]/70 dark:border-[#2C2C2C] grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {/* 1. Asset Tag */}
                  <div className="flex items-center justify-between p-1.5 px-2 rounded-lg bg-white dark:bg-[#1C1C1C] border border-[#EAE7DF]/70 dark:border-[#303030]">
                    <div className="min-w-0 pr-1">
                      <p className="text-[9px] uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] font-bold">
                        Asset Tag
                      </p>
                      <p
                        className="font-mono font-bold text-[#171717] dark:text-[#EDEDED] text-xs truncate"
                        title={activeAsset.assetTag}
                      >
                        {activeAsset.assetTag || '-'}
                      </p>
                    </div>
                    {activeAsset.assetTag && (
                      <TooltipTop content="Copy Asset Tag">
                        <button
                          type="button"
                          onClick={() => handleCopy(activeAsset.assetTag, 'tag')}
                          className="p-1 text-[#94A3B8] hover:text-[#1D63ED] rounded transition-colors cursor-pointer shrink-0"
                          aria-label="Copy Asset Tag"
                        >
                          {copiedKey === 'tag' ? (
                            <Check className="w-3.5 h-3.5 text-[#10B981]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </TooltipTop>
                    )}
                  </div>

                  {/* 2. Serial Number */}
                  <div className="flex items-center justify-between p-1.5 px-2 rounded-lg bg-white dark:bg-[#1C1C1C] border border-[#EAE7DF]/70 dark:border-[#303030]">
                    <div className="min-w-0 pr-1">
                      <p className="text-[9px] uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] font-bold">
                        Serial Number
                      </p>
                      <p
                        className="font-mono font-bold text-[#171717] dark:text-[#EDEDED] text-xs truncate"
                        title={activeAsset.serialNumber}
                      >
                        {activeAsset.serialNumber || '-'}
                      </p>
                    </div>
                    {activeAsset.serialNumber && (
                      <TooltipTop content="Copy Serial Number">
                        <button
                          type="button"
                          onClick={() => handleCopy(activeAsset.serialNumber, 'serial')}
                          className="p-1 text-[#94A3B8] hover:text-[#1D63ED] rounded transition-colors cursor-pointer shrink-0"
                          aria-label="Copy Serial Number"
                        >
                          {copiedKey === 'serial' ? (
                            <Check className="w-3.5 h-3.5 text-[#10B981]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </TooltipTop>
                    )}
                  </div>

                  {/* 3. RFID EPC */}
                  <div className="flex items-center justify-between p-1.5 px-2 rounded-lg bg-white dark:bg-[#1C1C1C] border border-[#EAE7DF]/70 dark:border-[#303030]">
                    <div className="min-w-0 pr-1">
                      <div className="flex items-center gap-1">
                        <Radio className="w-2.5 h-2.5 text-[#00a8e7]" />
                        <p className="text-[9px] uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] font-bold">
                          RFID EPC
                        </p>
                      </div>
                      <p
                        className="font-mono font-bold text-[#00a8e7] dark:text-[#38bdf8] text-xs truncate tracking-tight"
                        title={activeAsset.rfidEpc}
                      >
                        {activeAsset.rfidEpc || '-'}
                      </p>
                    </div>
                    {activeAsset.rfidEpc && (
                      <TooltipTop content="Copy RFID EPC">
                        <button
                          type="button"
                          onClick={() => handleCopy(activeAsset.rfidEpc, 'epc')}
                          className="p-1 text-[#94A3B8] hover:text-[#00a8e7] rounded transition-colors cursor-pointer shrink-0"
                          aria-label="Copy RFID EPC"
                        >
                          {copiedKey === 'epc' ? (
                            <Check className="w-3.5 h-3.5 text-[#10B981]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </TooltipTop>
                    )}
                  </div>

                  {/* 4. Asset Description */}
                  <div className="flex items-center justify-between p-1.5 px-2 rounded-lg bg-white dark:bg-[#1C1C1C] border border-[#EAE7DF]/70 dark:border-[#303030]">
                    <div className="min-w-0 pr-1">
                      <p className="text-[9px] uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] font-bold">
                        Asset Description
                      </p>
                      <p
                        className="font-bold text-[#1D63ED] dark:text-[#60A5FA] text-xs truncate"
                        title={activeAsset.assetDescription}
                      >
                        {activeAsset.assetDescription || '-'}
                      </p>
                    </div>
                    {activeAsset.assetDescription && (
                      <TooltipTop content="Copy Asset Description">
                        <button
                          type="button"
                          onClick={() => handleCopy(activeAsset.assetDescription, 'desc')}
                          className="p-1 text-[#94A3B8] hover:text-[#1D63ED] rounded transition-colors cursor-pointer shrink-0"
                          aria-label="Copy Asset Description"
                        >
                          {copiedKey === 'desc' ? (
                            <Check className="w-3.5 h-3.5 text-[#10B981]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </TooltipTop>
                    )}
                  </div>
                </div>
              </div>

              {/* Tile 2: Operational, Location & Movement Details */}
              <div className="p-2.5 sm:p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#242424] border border-[#EAE7DF]/80 dark:border-[#2F2F2F] transition-all hover:border-[#00a8e7]/30 flex flex-col justify-between gap-2.5">
                {/* Section 1: Stockroom */}
                <div className="pb-2 border-b border-[#EAE7DF]/70 dark:border-[#2F2F2F]">
                  <div className="flex items-center gap-1.5 mb-1">
                    <Building2 className="w-3.5 h-3.5 text-[#00a8e7] shrink-0" />
                    <span className="text-[9.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                      Stockroom
                    </span>
                  </div>
                  <p
                    className="font-bold text-[#171717] dark:text-[#EDEDED] text-xs sm:text-[13px] break-words leading-tight"
                    title={activeStockroomName}
                  >
                    {activeStockroomName}
                  </p>
                </div>

                {/* Section 2: Asset State & Service Request */}
                <div className="py-1 border-b border-[#EAE7DF]/70 dark:border-[#2F2F2F]">
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] mb-1">
                        Asset State &amp; Substate
                      </p>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md font-bold text-xs ${getAssetStateBadge(activeAsset.assetState)}`}>
                          {activeAsset.assetState || 'InStock'}
                        </span>
                        {activeAsset.substate && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md font-semibold text-[11px] bg-white dark:bg-[#1C1C1C] text-[#475569] dark:text-[#CBD5E1] border border-[#EAE7DF] dark:border-[#333333]">
                            {activeAsset.substate}
                          </span>
                        )}
                      </div>
                    </div>

                    <div>
                      <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] mb-1">
                        Service Request (RITM)
                      </p>
                      <div className="flex items-center justify-between gap-1 pt-0.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <FileText className="w-3.5 h-3.5 text-[#00a8e7] shrink-0" />
                          <span
                            className="font-mono font-bold text-[#171717] dark:text-[#EDEDED] text-xs truncate"
                            title={activeServiceRequest}
                          >
                            {activeServiceRequest}
                          </span>
                        </div>
                        {activeServiceRequest && activeServiceRequest !== '-' && (
                          <TooltipTop content="Copy Service Request">
                            <button
                              type="button"
                              onClick={() => handleCopy(activeServiceRequest, 'ritm')}
                              className="p-1 text-[#94A3B8] hover:text-[#00a8e7] rounded transition-colors cursor-pointer shrink-0"
                              aria-label="Copy Service Request"
                            >
                              {copiedKey === 'ritm' ? (
                                <Check className="w-3 h-3 text-[#10B981]" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </TooltipTop>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 3: Movement & Movement Date-Time */}
                <div className="pt-0.5">
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] mb-1">
                        Movement
                      </p>
                      <div
                        className={`flex items-center gap-1 font-bold text-xs ${
                          activeAsset.move === 'OUT'
                            ? 'text-[#DC2626]'
                            : 'text-[#059669]'
                        }`}
                      >
                        {activeAsset.move === 'OUT' ? (
                          <ArrowUpRight className="w-3.5 h-3.5 text-[#DC2626] stroke-[2.5]" />
                        ) : (
                          <ArrowDownLeft className="w-3.5 h-3.5 text-[#059669] stroke-[2.5]" />
                        )}
                        <span>{activeAsset.move}</span>
                      </div>
                    </div>

                    <div>
                      <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] mb-1">
                        Movement Date-Time
                      </p>
                      <div className="flex items-center gap-1 font-bold text-[#171717] dark:text-[#EDEDED] text-xs tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-[#F5A23A] shrink-0" />
                        <span>
                          {activeAsset.movementDateTime
                            ? activeAsset.movementDateTime
                                .replace('T', ' ')
                                .slice(0, 19)
                            : '-'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Full Div: Asset Movements / All Tagged Assets DataTable Card */}
        <div className="w-full bg-white dark:bg-[#1E1E1E] rounded-2xl border border-[#EAE7DF] dark:border-[#2C2C2C] flex flex-col justify-between shadow-2xs sm:overflow-visible overflow-hidden">
          {/* Table Toolbar Header (Sticky below cards) */}
          <div
            ref={toolbarRef}
            style={{ top: `${cardsBottomOffset}px` }}
            className="px-3 py-2 sm:px-4 sm:py-2 border-b border-[#EAE7DF]/70 dark:border-[#2C2C2C] bg-[#FAF9F6]/80 dark:bg-[#232323] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 shrink-0 lg:sticky lg:z-25 rounded-t-2xl"
          >
            {/* Left: Tab Switcher + Search input */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 min-w-0">
              {/* 2-Tab Switcher */}
              <div className="inline-flex items-center p-0.5 rounded-xl bg-white dark:bg-[#1E1E1E] border border-[#EAE7DF] dark:border-[#333333] shrink-0 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setActiveTab('movements')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    isMovementsTab
                      ? 'bg-[#E0F2FE] dark:bg-[#0284C7]/25 text-[#0369A1] dark:text-[#38BDF8] border border-[#BAE6FD] dark:border-[#0284C7]/40 shadow-2xs'
                      : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#171717] dark:hover:text-[#EDEDED] border border-transparent'
                  }`}
                >
                  <ArrowUpDown className="w-3 h-3" />
                  <span>Asset Movements</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-md text-[10px] font-extrabold tabular-nums ${
                      isMovementsTab
                        ? 'bg-white/90 dark:bg-[#0C4A6E]/60 text-[#0369A1] dark:text-[#7DD3FC]'
                        : 'bg-[#F1F5F9] dark:bg-[#1E1E1E] text-[#475569] dark:text-[#CBD5E1]'
                    }`}
                  >
                    {pagination.totalRecords}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('all-assets')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    !isMovementsTab
                      ? 'bg-[#E0F2FE] dark:bg-[#0284C7]/25 text-[#0369A1] dark:text-[#38BDF8] border border-[#BAE6FD] dark:border-[#0284C7]/40 shadow-2xs'
                      : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#171717] dark:hover:text-[#EDEDED] border border-transparent'
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  <span>All Tagged Assets</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-md text-[10px] font-extrabold tabular-nums ${
                      !isMovementsTab
                        ? 'bg-white/90 dark:bg-[#0C4A6E]/60 text-[#0369A1] dark:text-[#7DD3FC]'
                        : 'bg-[#F1F5F9] dark:bg-[#1E1E1E] text-[#475569] dark:text-[#CBD5E1]'
                    }`}
                  >
                    {summary?.totalTaggedAssets ?? allAssetsPagination.totalRecords}
                  </span>
                </button>
              </div>

              {/* Search input */}
              <div className="relative w-full sm:max-w-xs">
                <Search className="w-3.5 h-3.5 text-[#99958D] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder={
                    isMovementsTab
                      ? 'Search tag, serial, model, description, move...'
                      : 'Search tag, serial, model, state, location...'
                  }
                  value={isMovementsTab ? searchQuery : allAssetsSearch}
                  onChange={(e) => {
                    if (isMovementsTab) {
                      setSearchQuery(e.target.value)
                      setCurrentPage(1)
                    } else {
                      setAllAssetsSearch(e.target.value)
                      setAllAssetsPage(1)
                    }
                  }}
                  className="w-full h-8 pl-8 pr-7 text-xs bg-white dark:bg-[#181818] rounded-xl border border-[#EAE7DF] dark:border-[#333333] outline-none focus:border-[#1D63ED] focus:ring-1 focus:ring-[#1D63ED]/20 text-[#171717] dark:text-[#EDEDED] placeholder-[#99958D] transition-all"
                />
                {(isMovementsTab ? searchQuery : allAssetsSearch) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (isMovementsTab) {
                        setSearchQuery('')
                        setCurrentPage(1)
                      } else {
                        setAllAssetsSearch('')
                        setAllAssetsPage(1)
                      }
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#99958D] hover:text-[#171717] dark:hover:text-white p-0.5 cursor-pointer"
                    title="Clear search"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {/* Right: Rows Selector, Export Filters and Export Button */}
            <div className="flex items-center gap-2 justify-between sm:justify-end shrink-0">
              <div className="flex items-center gap-1.5 text-xs text-[#666666] dark:text-[#A0A0A0]">
                <span>Rows:</span>
                <select
                  value={activeRowsPerPage}
                  onChange={(e) => {
                    const val = e.target.value
                    const parsed = val === 'all' ? 'all' : Number(val)
                    if (isMovementsTab) {
                      setRowsPerPage(parsed)
                      setCurrentPage(1)
                    } else {
                      setAllAssetsRowsPerPage(parsed)
                      setAllAssetsPage(1)
                    }
                  }}
                  className="h-8 px-2 text-xs bg-white dark:bg-[#181818] border border-[#EAE7DF] dark:border-[#333333] rounded-xl text-[#171717] dark:text-[#EDEDED] outline-none cursor-pointer focus:border-[#1D63ED]"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value="all">All</option>
                </select>
              </div>

              {/* Fields / Column Chooser (Point 4) */}
              <div className="relative" ref={fieldPickerRef}>
                <TooltipBottom content="Add or hide table fields">
                  <button
                    type="button"
                    onClick={() => setIsFieldPickerOpen((prev) => !prev)}
                    className={`flex items-center gap-1.5 h-8 px-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer select-none ${
                      isFieldPickerOpen
                        ? 'bg-[#F0F6FF] dark:bg-[#132238] border-[#1D63ED]/40 text-[#1D63ED] dark:text-[#60A5FA]'
                        : 'bg-white dark:bg-[#181818] border-[#EAE7DF] dark:border-[#333333] text-[#475569] dark:text-[#CBD5E1] hover:border-[#1D63ED]/40'
                    }`}
                  >
                    <Columns3 className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">Fields</span>
                    <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-[#F1F5F9] dark:bg-[#2A2A2A] text-[#475569] dark:text-[#CBD5E1] text-[10px] font-bold tabular-nums">
                      {activeVisibleCols.length}
                    </span>
                  </button>
                </TooltipBottom>

                {isFieldPickerOpen && (
                  <div className="absolute right-0 mt-2 w-60 bg-white dark:bg-[#1E1E1E] border border-[#EAE7DF] dark:border-[#333333] rounded-2xl shadow-xl p-3 z-50">
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#EAE7DF]/70 dark:border-[#2C2C2C]">
                      <span className="text-xs font-bold text-[#171717] dark:text-[#EDEDED]">
                        Visible Fields
                      </span>
                      <button
                        type="button"
                        onClick={resetVisibleCols}
                        className="text-[11px] font-semibold text-[#1D63ED] dark:text-[#60A5FA] hover:underline cursor-pointer"
                      >
                        Reset
                      </button>
                    </div>
                    <div className="max-h-60 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden space-y-1">
                      {activeTabColumnDefs.map((col) => {
                        const checked = activeVisibleCols.includes(col.key)
                        return (
                          <label
                            key={col.key}
                            className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#FAF9F6] dark:hover:bg-[#252525] cursor-pointer text-xs text-[#171717] dark:text-[#EDEDED] select-none"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleVisibleCol(col.key)}
                              className="sr-only"
                            />
                            <span
                              className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                checked
                                  ? 'bg-[#1D63ED] border-[#1D63ED] text-white'
                                  : 'bg-white dark:bg-[#232323] border-[#CBD5E1] dark:border-[#444444]'
                              }`}
                            >
                              {checked && <Check className="w-3 h-3 stroke-[3]" />}
                            </span>
                            <span className="truncate font-medium">{col.label}</span>
                          </label>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Export to Excel Button + Filters Popover */}
              <div className="relative" ref={exportFiltersRef}>
                <TooltipBottom
                  content={
                    !hasData
                      ? 'No data available to export'
                      : isExportingExcel
                      ? `Exporting... ${exportProgress}%`
                      : 'Configure filters & export to Excel (.xlsx)'
                  }
                >
                  <button
                    type="button"
                    disabled={!hasData || isExportingExcel}
                    onClick={() => setIsExportFiltersOpen((prev) => !prev)}
                    className="relative overflow-hidden flex items-center gap-1.5 h-8 px-3.5 rounded-xl bg-[#00875A] hover:bg-[#00704A] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-[#00875A] text-white text-xs font-semibold transition-all cursor-pointer shadow-xs select-none"
                  >
                    {/* Animated background progress fill inside the button itself */}
                    {isExportingExcel && (
                      <div
                        className="absolute inset-y-0 left-0 bg-[#006644] transition-all duration-200 ease-out z-0"
                        style={{ width: `${exportProgress}%` }}
                      />
                    )}

                    {/* Crisp bottom progress line */}
                    {isExportingExcel && (
                      <div className="absolute bottom-0 left-0 right-0 h-1 bg-black/25 z-0">
                        <div
                          className="h-full bg-white transition-all duration-200 ease-out"
                          style={{ width: `${exportProgress}%` }}
                        />
                      </div>
                    )}

                    <span className="relative z-10 flex items-center gap-1.5">
                      {isExportingExcel ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                          <span>Exporting... {exportProgress > 0 ? `${exportProgress}%` : ''}</span>
                        </>
                      ) : (
                        <>
                          <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                          <span>Export to Excel</span>
                          {activeExportFilterCount > 0 && (
                            <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-white text-[#00875A] text-[10px] font-extrabold tabular-nums">
                              {activeExportFilterCount}
                            </span>
                          )}
                        </>
                      )}
                    </span>
                  </button>
                </TooltipBottom>

              </div>
            </div>
          </div>

          {/* Mobile Sort Strip */}
          {isMovementsTab ? (
            <div className="md:hidden px-3 py-2 border-b border-[#EAE7DF]/60 dark:border-[#2C2C2C] bg-[#FAF9F6]/60 dark:bg-[#202020] flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#99958D] shrink-0 mr-0.5">
                Sort:
              </span>
              {(
                [
                  { key: 'movementDateTime', label: 'Time' },
                  { key: 'move', label: 'Move' },
                  { key: 'assetTag', label: 'Tag' },
                  { key: 'makeModel', label: 'Model' }
                ] as const
              ).map((opt) => {
                const active = sortField === opt.key
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handleSort(opt.key)}
                    className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#171717] dark:bg-white text-white dark:text-[#171717] border-[#171717] dark:border-white'
                        : 'bg-white dark:bg-[#181818] text-[#666666] dark:text-[#A0A0A0] border-[#EAE7DF] dark:border-[#333333]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {active && <span className="text-[10px]">{sortOrder === 'asc' ? '↑' : '↓'}</span>}
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="md:hidden px-3 py-2 border-b border-[#EAE7DF]/60 dark:border-[#2C2C2C] bg-[#FAF9F6]/60 dark:bg-[#202020] flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#99958D] shrink-0 mr-0.5">
                Sort:
              </span>
              {(
                [
                  { key: 'ASSET_TAG', label: 'Tag' },
                  { key: 'SERIAL_NO', label: 'Serial' },
                  { key: 'MAKE_MODEL', label: 'Model' },
                  { key: 'STATE', label: 'State' },
                  { key: 'LOCATION', label: 'Location' }
                ] as const
              ).map((opt) => {
                const active = allAssetsSortField === opt.key
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handleAllAssetsSort(opt.key)}
                    className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#171717] dark:bg-white text-white dark:text-[#171717] border-[#171717] dark:border-white'
                        : 'bg-white dark:bg-[#181818] text-[#666666] dark:text-[#A0A0A0] border-[#EAE7DF] dark:border-[#333333]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {active && (
                      <span className="text-[10px]">
                        {allAssetsSortOrder === 'asc' ? '↑' : '↓'}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          )}

          {/* Mobile Touch Card View */}
          {isMovementsTab ? (
            <div
              className={`md:hidden divide-y divide-[#EAE7DF]/60 dark:divide-[#2C2C2C] transition-opacity duration-200 ${
                isLoading ? 'opacity-50' : 'opacity-100'
              }`}
            >
              {movementRows.length === 0 ? (
                <div className="py-8 px-4 text-center text-[#99958D]">
                  {isLoading ? (
                    <div className="flex items-center justify-center gap-2 py-4">
                      <Loader2 className="w-4 h-4 animate-spin text-[#1D63ED]" />
                      <span className="font-medium text-xs">Loading movement records...</span>
                    </div>
                  ) : (
                    <>
                      <p className="font-medium text-xs">No matching movement records found.</p>
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('')
                            setCurrentPage(1)
                          }}
                          className="mt-1.5 text-xs text-[#00a8e7] hover:underline cursor-pointer"
                        >
                          Clear search query
                        </button>
                      )}
                    </>
                  )}
                </div>
              ) : (
                movementRows.map((item, idx) => {
                  const { dateStr, timeStr } = formatMovementDateTime(item.movementDateTime)
                  const isTopRow = idx === 0
                  const itemMove = normalizeMove(item.move) || 'IN'
                  const isMoveOut = itemMove === 'OUT'
                  const rowKey = item.rfidEpc || item.assetTag || String(item.assetId)

                  return (
                    <div
                      key={`mobile-${rowKey}`}
                      onClick={() => handleOpenAssetDetail(item.assetId)}
                      className={`p-3 transition-colors cursor-pointer ${
                        isTopRow
                          ? isMoveOut
                            ? 'bg-[#FEF2F2] dark:bg-[#451A1A]/30 border-l-4 border-l-[#DC2626]'
                            : 'bg-[#ECFDF5] dark:bg-[#064E3B]/25 border-l-4 border-l-[#059669]'
                          : 'bg-white dark:bg-[#1E1E1E] hover:bg-[#FAF9F6] dark:hover:bg-[#252525]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#1D63ED] dark:text-[#60A5FA] tabular-nums truncate">
                            {item.assetTag}
                          </div>
                          <div className="text-xs font-semibold text-[#171717] dark:text-[#EDEDED] truncate mt-0.5">
                            {item.makeModel}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-bold tracking-wider ${
                            isMoveOut
                              ? 'bg-[#FEE2E2] dark:bg-[#7F1D1D] text-[#DC2626] dark:text-[#FCA5A5] border border-[#FECACA] dark:border-[#991B1B]/50'
                              : 'bg-[#D1FAE5] dark:bg-[#065F46] text-[#059669] dark:text-[#6EE7B7] border border-[#A7F3D0] dark:border-[#047857]/50'
                          }`}
                        >
                          {isMoveOut ? (
                            <ArrowUpRight className="w-3 h-3 stroke-[2.5]" />
                          ) : (
                            <ArrowDownLeft className="w-3 h-3 stroke-[2.5]" />
                          )}
                          <span>{itemMove}</span>
                        </span>
                      </div>

                      {(item.assetDescription || item.subAssetType || item.assetType) && (
                        <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] truncate mt-1">
                          {item.assetDescription || item.subAssetType || item.assetType}
                        </p>
                      )}

                      {(item.assetState || item.substate) && (
                        <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                          {item.assetState && (
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md font-bold text-[10px] ${getAssetStateBadge(
                                item.assetState
                              )}`}
                            >
                              {item.assetState}
                            </span>
                          )}
                          {item.substate && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9.5px] font-semibold bg-[#F8FAFC] dark:bg-[#252525] text-[#475569] dark:text-[#CBD5E1] border border-[#EAE7DF] dark:border-[#333333]">
                              {item.substate}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="mt-2 pt-1.5 border-t border-[#EAE7DF]/50 dark:border-[#2C2C2C]/60 flex items-center justify-between gap-2 text-[10.5px] text-[#64748B] dark:text-[#94A3B8]">
                        <span className="font-mono truncate">S/N: {item.serialNumber || '-'}</span>
                        <span className="tabular-nums shrink-0 font-medium">
                          {dateStr} • {timeStr}
                        </span>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          ) : (
            <div
              className={`md:hidden divide-y divide-[#EAE7DF]/60 dark:divide-[#2C2C2C] transition-opacity duration-200 ${
                isLoadingAllAssets ? 'opacity-50' : 'opacity-100'
              }`}
            >
              {allAssetsRows.length === 0 ? (
                <div className="py-8 px-4 text-center text-[#99958D]">
                  {isLoadingAllAssets ? (
                    <div className="flex items-center justify-center gap-2 py-4">
                      <Loader2 className="w-4 h-4 animate-spin text-[#1D63ED]" />
                      <span className="font-medium text-xs">Loading tagged assets...</span>
                    </div>
                  ) : (
                    <>
                      <p className="font-medium text-xs">No matching tagged assets found.</p>
                      {allAssetsSearch && (
                        <button
                          type="button"
                          onClick={() => {
                            setAllAssetsSearch('')
                            setAllAssetsPage(1)
                          }}
                          className="mt-1.5 text-xs text-[#00a8e7] hover:underline cursor-pointer"
                        >
                          Clear search query
                        </button>
                      )}
                    </>
                  )}
                </div>
              ) : (
                allAssetsRows.map((item) => (
                  <div
                    key={`mobile-all-${item.assetId}-${item.assetTag}`}
                    onClick={() => handleOpenAssetDetail(item.assetId)}
                    className="p-3 bg-white dark:bg-[#1E1E1E] hover:bg-[#FAF9F6] dark:hover:bg-[#252525] transition-colors cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#1D63ED] dark:text-[#60A5FA] tabular-nums truncate">
                          {item.assetTag}
                        </div>
                        <div className="text-xs font-semibold text-[#171717] dark:text-[#EDEDED] truncate mt-0.5">
                          {item.makeModel || item.assetDescription || '-'}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md font-bold text-[10px] ${getAssetStateBadge(
                            item.assetState
                          )}`}
                        >
                          {item.assetState || 'InStock'}
                        </span>
                        {item.substate && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9.5px] font-semibold bg-[#F8FAFC] dark:bg-[#252525] text-[#475569] dark:text-[#CBD5E1] border border-[#EAE7DF] dark:border-[#333333]">
                            {item.substate}
                          </span>
                        )}
                      </div>
                    </div>

                    {(item.assetDescription || item.subAssetType || item.assetType) && (
                      <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] truncate mt-1">
                        {item.assetDescription || item.subAssetType || item.assetType}
                      </p>
                    )}

                    <div className="mt-2 pt-1.5 border-t border-[#EAE7DF]/50 dark:border-[#2C2C2C]/60 flex items-center justify-between gap-2 text-[10.5px] text-[#64748B] dark:text-[#94A3B8]">
                      <span className="font-mono truncate">S/N: {item.serialNumber || '-'}</span>
                      <span className="truncate font-medium inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-[#99958D] shrink-0" />
                        {item.assetLocation || item.assignedTo || '-'}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Desktop Table Container */}
          {isMovementsTab ? (
            <div
              className={`hidden md:block w-full overflow-x-auto [scrollbar-width:thin] ${
                visibleMovementCols.length <= 7 ? 'lg:overflow-visible' : ''
              }`}
            >
            <table
              className={`text-left border-collapse select-none text-xs ${
                visibleMovementCols.length > 7
                  ? 'w-auto min-w-full table-auto whitespace-nowrap'
                  : 'w-full min-w-[780px] lg:min-w-full table-fixed'
              }`}
            >
              <thead
                style={
                  visibleMovementCols.length <= 7
                    ? { top: `${cardsBottomOffset + toolbarHeight}px` }
                    : undefined
                }
                className={`border-b border-[#EAE7DF] dark:border-[#2C2C2C] shadow-2xs ${
                  visibleMovementCols.length <= 7 ? 'lg:sticky lg:z-20' : ''
                }`}
              >
                <tr className="bg-[#F4F7FB] dark:bg-[#252830]">
                  {visibleMovementCols.includes('assetTag') && (
                    <th
                      onClick={() => handleSort('assetTag')}
                      className="py-1.5 px-2.5 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider w-[14%] cursor-pointer hover:text-[#171717] dark:hover:text-white transition-colors bg-[#F4F7FB] dark:bg-[#252830]"
                    >
                      <div className="flex items-center gap-1">
                        <span>Asset Tag</span>
                        {sortField !== 'assetTag' ? (
                          <ArrowUpDown className="w-3 h-3 text-[#94A3B8] shrink-0" />
                        ) : sortOrder === 'asc' ? (
                          <ArrowUp className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399] shrink-0" />
                        ) : (
                          <ArrowDown className="w-3.5 h-3.5 text-[#DC2626] dark:text-[#F87171] shrink-0" />
                        )}
                      </div>
                    </th>
                  )}
                  {visibleMovementCols.includes('serialNumber') && (
                    <th
                      onClick={() => handleSort('serialNumber')}
                      className="py-1.5 px-2.5 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider w-[12%] cursor-pointer hover:text-[#171717] dark:hover:text-white transition-colors bg-[#F4F7FB] dark:bg-[#252830]"
                    >
                      <div className="flex items-center gap-1">
                        <span>Serial No</span>
                        {sortField !== 'serialNumber' ? (
                          <ArrowUpDown className="w-3 h-3 text-[#94A3B8] shrink-0" />
                        ) : sortOrder === 'asc' ? (
                          <ArrowUp className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399] shrink-0" />
                        ) : (
                          <ArrowDown className="w-3.5 h-3.5 text-[#DC2626] dark:text-[#F87171] shrink-0" />
                        )}
                      </div>
                    </th>
                  )}
                  {visibleMovementCols.includes('makeModel') && (
                    <th
                      onClick={() => handleSort('makeModel')}
                      className="py-1.5 px-2.5 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider w-[16%] cursor-pointer hover:text-[#171717] dark:hover:text-white transition-colors bg-[#F4F7FB] dark:bg-[#252830]"
                    >
                      <div className="flex items-center gap-1">
                        <span>Make / Model</span>
                        {sortField !== 'makeModel' ? (
                          <ArrowUpDown className="w-3 h-3 text-[#94A3B8] shrink-0" />
                        ) : sortOrder === 'asc' ? (
                          <ArrowUp className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399] shrink-0" />
                        ) : (
                          <ArrowDown className="w-3.5 h-3.5 text-[#DC2626] dark:text-[#F87171] shrink-0" />
                        )}
                      </div>
                    </th>
                  )}
                  {visibleMovementCols.includes('assetDescription') && (
                    <th
                      onClick={() => handleSort('assetDescription')}
                      className="py-1.5 px-2.5 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider w-[22%] cursor-pointer hover:text-[#171717] dark:hover:text-white transition-colors bg-[#F4F7FB] dark:bg-[#252830]"
                    >
                      <div className="flex items-center gap-1">
                        <span>Asset Description</span>
                        {sortField !== 'assetDescription' ? (
                          <ArrowUpDown className="w-3 h-3 text-[#94A3B8] shrink-0" />
                        ) : sortOrder === 'asc' ? (
                          <ArrowUp className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399] shrink-0" />
                        ) : (
                          <ArrowDown className="w-3.5 h-3.5 text-[#DC2626] dark:text-[#F87171] shrink-0" />
                        )}
                      </div>
                    </th>
                  )}
                  {visibleMovementCols.includes('stateSubstate') && (
                    <th className="py-1.5 px-2 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider w-[17%] bg-[#F4F7FB] dark:bg-[#252830]">
                      <span>State &amp; Substate</span>
                    </th>
                  )}
                  {visibleMovementCols.includes('rfidEpc') && (
                    <th className="py-1.5 px-2 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider bg-[#F4F7FB] dark:bg-[#252830]">
                      <span>RFID EPC</span>
                    </th>
                  )}
                  {visibleMovementCols.includes('assetType') && (
                    <th className="py-1.5 px-2 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider bg-[#F4F7FB] dark:bg-[#252830]">
                      <span>Asset Type</span>
                    </th>
                  )}
                  {visibleMovementCols.includes('subAssetType') && (
                    <th className="py-1.5 px-2 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider bg-[#F4F7FB] dark:bg-[#252830]">
                      <span>Sub Asset Type</span>
                    </th>
                  )}
                  {visibleMovementCols.includes('move') && (
                    <th
                      onClick={() => handleSort('move')}
                      className="py-1.5 px-2.5 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider text-center w-[8%] cursor-pointer hover:text-[#171717] dark:hover:text-white transition-colors bg-[#F4F7FB] dark:bg-[#252830]"
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span>Move</span>
                        {sortField !== 'move' ? (
                          <ArrowUpDown className="w-3 h-3 text-[#94A3B8] shrink-0" />
                        ) : sortOrder === 'asc' ? (
                          <ArrowUp className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399] shrink-0" />
                        ) : (
                          <ArrowDown className="w-3.5 h-3.5 text-[#DC2626] dark:text-[#F87171] shrink-0" />
                        )}
                      </div>
                    </th>
                  )}
                  {visibleMovementCols.includes('movementDateTime') && (
                    <th
                      onClick={() => handleSort('movementDateTime')}
                      className="py-1.5 px-2.5 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider text-right w-[11%] cursor-pointer hover:text-[#171717] dark:hover:text-white transition-colors bg-[#F4F7FB] dark:bg-[#252830]"
                    >
                      <div className="flex items-center justify-end gap-1">
                        <span>Date-Time</span>
                        {sortField !== 'movementDateTime' ? (
                          <ArrowUpDown className="w-3 h-3 text-[#94A3B8] shrink-0" />
                        ) : sortOrder === 'asc' ? (
                          <ArrowUp className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399] shrink-0" />
                        ) : (
                          <ArrowDown className="w-3.5 h-3.5 text-[#DC2626] dark:text-[#F87171] shrink-0" />
                        )}
                      </div>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody
                ref={tbodyRef}
                className={`divide-y divide-[#EAE7DF]/60 dark:divide-[#2C2C2C] transition-opacity duration-200 ${
                  isLoading ? 'opacity-50' : 'opacity-100'
                }`}
              >
                {movementRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[#99958D]">
                      {isLoading ? (
                        <div className="flex items-center justify-center gap-2 py-4">
                          <Loader2 className="w-4 h-4 animate-spin text-[#1D63ED]" />
                          <span className="font-medium text-xs">
                            Loading movement records...
                          </span>
                        </div>
                      ) : (
                        <>
                          <p className="font-medium text-xs">
                            No matching movement records found.
                          </p>
                          {searchQuery && (
                            <button
                              type="button"
                              onClick={() => {
                                setSearchQuery('')
                                setCurrentPage(1)
                              }}
                              className="mt-1.5 text-xs text-[#00a8e7] hover:underline cursor-pointer"
                            >
                              Clear search query
                            </button>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                ) : (
                  movementRows.map((item, idx) => {
                    const { dateStr, timeStr } = formatMovementDateTime(
                      item.movementDateTime
                    )
                    const isTopRow = idx === 0
                    const itemMove = normalizeMove(item.move) || 'IN'
                    const isMoveOut = itemMove === 'OUT'
                    const rowKey = item.rfidEpc || item.assetTag || String(item.assetId)
                    const isPromoted = recentlyPromotedKey === rowKey

                    // Only the latest record at index 0 keeps green or red bg; all other rows use odd/even colors
                    const rowBgClass = isTopRow
                      ? isMoveOut
                        ? 'bg-[#FEF2F2] dark:bg-[#451A1A]/30 hover:bg-[#FEE2E2] dark:hover:bg-[#451A1A]/45'
                        : 'bg-[#ECFDF5] dark:bg-[#064E3B]/25 hover:bg-[#D1FAE5] dark:hover:bg-[#064E3B]/40'
                      : idx % 2 === 0
                      ? 'bg-white dark:bg-[#1E1E1E] hover:bg-[#F3F0E6] dark:hover:bg-[#252525]'
                      : 'bg-[#F9F8F5] dark:bg-[#181818] hover:bg-[#F3F0E6] dark:hover:bg-[#252525]'

                    const rowBorderClass = isTopRow
                      ? isMoveOut
                        ? 'border-[#FECACA]/60 dark:border-[#7F1D1D]/40'
                        : 'border-[#A7F3D0]/60 dark:border-[#047857]/40'
                      : 'border-[#EAE7DF]/40 dark:border-[#2C2C2C]/40'

                    const promotionClass = isPromoted
                      ? isMoveOut
                        ? 'row-promoted-active-red'
                        : 'row-promoted-active-green'
                      : ''

                    return (
                      <tr
                        key={rowKey}
                        data-row-key={rowKey}
                        data-row-index={idx}
                        onClick={() => handleOpenAssetDetail(item.assetId)}
                        title="Click to view full asset details"
                        className={`group transition-colors border-b cursor-pointer ${rowBorderClass} ${
                          promotionClass || rowBgClass
                        }`}
                      >
                        {/* Asset Tag */}
                        {visibleMovementCols.includes('assetTag') && (
                          <td className="py-1 px-2.5 font-bold text-[#1D63ED] dark:text-[#60A5FA] tabular-nums text-xs whitespace-nowrap">
                            {item.assetTag}
                          </td>
                        )}

                        {/* Serial No */}
                        {visibleMovementCols.includes('serialNumber') && (
                          <td className="py-1 px-2.5 font-medium text-[#171717] dark:text-[#EDEDED] text-xs whitespace-nowrap">
                            {item.serialNumber}
                          </td>
                        )}

                        {/* Make / Model */}
                        {visibleMovementCols.includes('makeModel') && (
                          <td className="py-1 px-2.5 font-medium text-[#171717] dark:text-[#EDEDED] text-xs">
                            <div
                              className="truncate max-w-[140px] sm:max-w-none"
                              title={item.makeModel}
                            >
                              {item.makeModel}
                            </div>
                          </td>
                        )}

                        {/* Asset Description */}
                        {visibleMovementCols.includes('assetDescription') && (
                          <td className="py-1 px-2.5 text-[#475569] dark:text-[#94A3B8] text-xs font-medium">
                            <div
                              className="truncate max-w-[200px] sm:max-w-none"
                              title={
                                item.assetDescription ||
                                item.subAssetType ||
                                item.assetType
                              }
                            >
                              {item.assetDescription ||
                                item.subAssetType ||
                                item.assetType}
                            </div>
                          </td>
                        )}

                        {/* State & Substate */}
                        {visibleMovementCols.includes('stateSubstate') && (
                          <td className="py-1 px-2 text-xs whitespace-nowrap">
                            <div className="flex items-center gap-1 flex-nowrap whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md font-bold text-[10px] shrink-0 ${getAssetStateBadge(
                                  item.assetState
                                )}`}
                              >
                                {item.assetState || 'InStock'}
                              </span>
                              {item.substate && (
                                <span
                                  className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-white dark:bg-[#252525] text-[#475569] dark:text-[#CBD5E1] border border-[#EAE7DF] dark:border-[#333333] whitespace-nowrap shrink-0"
                                  title={item.substate}
                                >
                                  {item.substate}
                                </span>
                              )}
                            </div>
                          </td>
                        )}

                        {visibleMovementCols.includes('rfidEpc') && (
                          <td className="py-1 px-2 text-xs font-mono text-[#475569] dark:text-[#94A3B8] truncate">
                            {item.rfidEpc || '-'}
                          </td>
                        )}

                        {visibleMovementCols.includes('assetType') && (
                          <td className="py-1 px-2 text-xs text-[#475569] dark:text-[#94A3B8] truncate">
                            {item.assetType || '-'}
                          </td>
                        )}

                        {visibleMovementCols.includes('subAssetType') && (
                          <td className="py-1 px-2 text-xs text-[#475569] dark:text-[#94A3B8] truncate">
                            {item.subAssetType || '-'}
                          </td>
                        )}

                        {/* Move (Badge inside uniform row background) */}
                        {visibleMovementCols.includes('move') && (
                          <td className="py-1 px-2.5 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wider shadow-2xs ${
                                isMoveOut
                                  ? 'bg-[#FEE2E2] dark:bg-[#7F1D1D] text-[#DC2626] dark:text-[#FCA5A5] border border-[#FECACA] dark:border-[#991B1B]/50'
                                  : 'bg-[#D1FAE5] dark:bg-[#065F46] text-[#059669] dark:text-[#6EE7B7] border border-[#A7F3D0] dark:border-[#047857]/50'
                              }`}
                            >
                              {isMoveOut ? (
                                <ArrowUpRight className="w-3 h-3 stroke-[2.5]" />
                              ) : (
                                <ArrowDownLeft className="w-3 h-3 stroke-[2.5]" />
                              )}
                              <span>{itemMove}</span>
                            </span>
                          </td>
                        )}

                        {/* Date-Time */}
                        {visibleMovementCols.includes('movementDateTime') && (
                          <td className="py-1 px-2.5 whitespace-nowrap leading-tight text-right">
                            <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8] font-normal mb-0.5">
                              {dateStr}
                            </div>
                            <div className="font-bold text-[#171717] dark:text-[#EDEDED] tabular-nums text-xs">
                              {timeStr}
                            </div>
                          </td>
                        )}
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
          ) : (
            <div
              className={`hidden md:block w-full overflow-x-auto [scrollbar-width:thin] ${
                visibleAllAssetCols.length <= 6 ? 'lg:overflow-visible' : ''
              }`}
            >
              <table
                className={`text-left border-collapse select-none text-xs ${
                  visibleAllAssetCols.length > 6
                    ? 'w-auto min-w-full table-auto whitespace-nowrap'
                    : 'w-full min-w-[820px] lg:min-w-full table-fixed'
                }`}
              >
                <thead
                  style={
                    visibleAllAssetCols.length <= 6
                      ? { top: `${cardsBottomOffset + toolbarHeight}px` }
                      : undefined
                  }
                  className={`border-b border-[#EAE7DF] dark:border-[#2C2C2C] shadow-2xs ${
                    visibleAllAssetCols.length <= 6 ? 'lg:sticky lg:z-20' : ''
                  }`}
                >
                  <tr className="bg-[#F4F7FB] dark:bg-[#252830]">
                    {visibleAllAssetCols.includes('assetTag') && (
                      <th
                        onClick={() => handleAllAssetsSort('ASSET_TAG')}
                        className="py-1.5 px-2.5 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider w-[15%] cursor-pointer hover:text-[#171717] dark:hover:text-white transition-colors bg-[#F4F7FB] dark:bg-[#252830]"
                      >
                        <div className="flex items-center gap-1">
                          <span>Asset Tag</span>
                          {allAssetsSortField !== 'ASSET_TAG' ? (
                            <ArrowUpDown className="w-3 h-3 text-[#94A3B8] shrink-0" />
                          ) : allAssetsSortOrder === 'asc' ? (
                            <ArrowUp className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399] shrink-0" />
                          ) : (
                            <ArrowDown className="w-3.5 h-3.5 text-[#DC2626] dark:text-[#F87171] shrink-0" />
                          )}
                        </div>
                      </th>
                    )}
                    {visibleAllAssetCols.includes('serialNumber') && (
                      <th
                        onClick={() => handleAllAssetsSort('SERIAL_NO')}
                        className="py-1.5 px-2 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider w-[16%] cursor-pointer hover:text-[#171717] dark:hover:text-white transition-colors bg-[#F4F7FB] dark:bg-[#252830]"
                      >
                        <div className="flex items-center gap-1">
                          <span>Serial No</span>
                          {allAssetsSortField !== 'SERIAL_NO' ? (
                            <ArrowUpDown className="w-3 h-3 text-[#94A3B8] shrink-0" />
                          ) : allAssetsSortOrder === 'asc' ? (
                            <ArrowUp className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399] shrink-0" />
                          ) : (
                            <ArrowDown className="w-3.5 h-3.5 text-[#DC2626] dark:text-[#F87171] shrink-0" />
                          )}
                        </div>
                      </th>
                    )}
                    {visibleAllAssetCols.includes('makeModel') && (
                      <th
                        onClick={() => handleAllAssetsSort('MAKE_MODEL')}
                        className="py-1.5 px-2 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider w-[24%] cursor-pointer hover:text-[#171717] dark:hover:text-white transition-colors bg-[#F4F7FB] dark:bg-[#252830]"
                      >
                        <div className="flex items-center gap-1">
                          <span>Make / Model</span>
                          {allAssetsSortField !== 'MAKE_MODEL' ? (
                            <ArrowUpDown className="w-3 h-3 text-[#94A3B8] shrink-0" />
                          ) : allAssetsSortOrder === 'asc' ? (
                            <ArrowUp className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399] shrink-0" />
                          ) : (
                            <ArrowDown className="w-3.5 h-3.5 text-[#DC2626] dark:text-[#F87171] shrink-0" />
                          )}
                        </div>
                      </th>
                    )}
                    {visibleAllAssetCols.includes('stateSubstate') && (
                      <th
                        onClick={() => handleAllAssetsSort('STATE')}
                        className="py-1.5 px-2 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider w-[20%] cursor-pointer hover:text-[#171717] dark:hover:text-white transition-colors bg-[#F4F7FB] dark:bg-[#252830]"
                      >
                        <div className="flex items-center gap-1">
                          <span>State &amp; Substate</span>
                          {allAssetsSortField !== 'STATE' ? (
                            <ArrowUpDown className="w-3 h-3 text-[#94A3B8] shrink-0" />
                          ) : allAssetsSortOrder === 'asc' ? (
                            <ArrowUp className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399] shrink-0" />
                          ) : (
                            <ArrowDown className="w-3.5 h-3.5 text-[#DC2626] dark:text-[#F87171] shrink-0" />
                          )}
                        </div>
                      </th>
                    )}
                    {visibleAllAssetCols.includes('assetLocation') && (
                      <th
                        onClick={() => handleAllAssetsSort('LOCATION')}
                        className="py-1.5 px-2 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider w-[16%] cursor-pointer hover:text-[#171717] dark:hover:text-white transition-colors bg-[#F4F7FB] dark:bg-[#252830]"
                      >
                        <div className="flex items-center gap-1">
                          <span>Location</span>
                          {allAssetsSortField !== 'LOCATION' ? (
                            <ArrowUpDown className="w-3 h-3 text-[#94A3B8] shrink-0" />
                          ) : allAssetsSortOrder === 'asc' ? (
                            <ArrowUp className="w-3.5 h-3.5 text-[#059669] dark:text-[#34D399] shrink-0" />
                          ) : (
                            <ArrowDown className="w-3.5 h-3.5 text-[#DC2626] dark:text-[#F87171] shrink-0" />
                          )}
                        </div>
                      </th>
                    )}
                    {visibleAllAssetCols.includes('assignedTo') && (
                      <th className="py-1.5 px-2 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider bg-[#F4F7FB] dark:bg-[#252830]">
                        <span>Assigned To</span>
                      </th>
                    )}
                    {visibleAllAssetCols.includes('assetDescription') && (
                      <th className="py-1.5 px-2 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider bg-[#F4F7FB] dark:bg-[#252830]">
                        <span>Asset Description</span>
                      </th>
                    )}
                    {visibleAllAssetCols.includes('assetType') && (
                      <th className="py-1.5 px-2 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider bg-[#F4F7FB] dark:bg-[#252830]">
                        <span>Asset Type</span>
                      </th>
                    )}
                    {visibleAllAssetCols.includes('subAssetType') && (
                      <th className="py-1.5 px-2 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider bg-[#F4F7FB] dark:bg-[#252830]">
                        <span>Sub Asset Type</span>
                      </th>
                    )}
                    {visibleAllAssetCols.includes('assetRegion') && (
                      <th className="py-1.5 px-2 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider bg-[#F4F7FB] dark:bg-[#252830]">
                        <span>Region</span>
                      </th>
                    )}
                    {visibleAllAssetCols.includes('stockroomName') && (
                      <th className="py-1.5 px-2 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider bg-[#F4F7FB] dark:bg-[#252830]">
                        <span>Stockroom</span>
                      </th>
                    )}
                    {visibleAllAssetCols.includes('rfidEpc') && (
                      <th className="py-1.5 px-2 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider bg-[#F4F7FB] dark:bg-[#252830]">
                        <span>RFID EPC</span>
                      </th>
                    )}
                    {visibleAllAssetCols.includes('taggedDate') && (
                      <th className="py-1.5 px-2 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider bg-[#F4F7FB] dark:bg-[#252830]">
                        <span>Tagged Date</span>
                      </th>
                    )}
                    {visibleAllAssetCols.includes('serviceRequest') && (
                      <th className="py-1.5 px-2 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8] uppercase tracking-wider bg-[#F4F7FB] dark:bg-[#252830]">
                        <span>Service Request</span>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody
                  className={`divide-y divide-[#EAE7DF]/60 dark:divide-[#2C2C2C] transition-opacity duration-200 ${
                    isLoadingAllAssets ? 'opacity-50' : 'opacity-100'
                  }`}
                >
                  {allAssetsRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-[#99958D]">
                        {isLoadingAllAssets ? (
                          <div className="flex items-center justify-center gap-2 py-4">
                            <Loader2 className="w-4 h-4 animate-spin text-[#1D63ED]" />
                            <span className="font-medium text-xs">
                              Loading tagged assets...
                            </span>
                          </div>
                        ) : (
                          <>
                            <p className="font-medium text-xs">
                              No matching tagged assets found.
                            </p>
                            {allAssetsSearch && (
                              <button
                                type="button"
                                onClick={() => {
                                  setAllAssetsSearch('')
                                  setAllAssetsPage(1)
                                }}
                                className="mt-1.5 text-xs text-[#00a8e7] hover:underline cursor-pointer"
                              >
                                Clear search query
                              </button>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                  ) : (
                    allAssetsRows.map((item, idx) => (
                      <tr
                        key={`all-${item.assetId}-${item.assetTag}`}
                        onClick={() => handleOpenAssetDetail(item.assetId)}
                        title="Click to view full asset details"
                        className={`group transition-colors border-b border-[#EAE7DF]/40 dark:border-[#2C2C2C]/40 cursor-pointer ${
                          idx % 2 === 0
                            ? 'bg-white dark:bg-[#1E1E1E] hover:bg-[#F3F0E6] dark:hover:bg-[#252525]'
                            : 'bg-[#F9F8F5] dark:bg-[#181818] hover:bg-[#F3F0E6] dark:hover:bg-[#252525]'
                        }`}
                      >
                        {/* Asset Tag */}
                        {visibleAllAssetCols.includes('assetTag') && (
                          <td className="py-1.5 px-2.5 font-bold text-[#1D63ED] dark:text-[#60A5FA] tabular-nums text-xs whitespace-nowrap">
                            {item.assetTag}
                          </td>
                        )}

                        {/* Serial No */}
                        {visibleAllAssetCols.includes('serialNumber') && (
                          <td className="py-1.5 px-2 font-medium text-[#171717] dark:text-[#EDEDED] text-xs whitespace-nowrap">
                            <div className="truncate" title={item.serialNumber}>
                              {item.serialNumber || '-'}
                            </div>
                          </td>
                        )}

                        {/* Make / Model */}
                        {visibleAllAssetCols.includes('makeModel') && (
                          <td className="py-1.5 px-2 text-xs">
                            <div
                              className="font-medium text-[#171717] dark:text-[#EDEDED] truncate"
                              title={item.makeModel}
                            >
                              {item.makeModel || '-'}
                            </div>
                            {(item.assetDescription || item.subAssetType || item.assetType) && (
                              <div
                                className="text-[10px] text-[#64748B] dark:text-[#94A3B8] truncate"
                                title={item.assetDescription || item.subAssetType || item.assetType}
                              >
                                {item.assetDescription || item.subAssetType || item.assetType}
                              </div>
                            )}
                          </td>
                        )}

                        {/* State & Substate */}
                        {visibleAllAssetCols.includes('stateSubstate') && (
                          <td className="py-1.5 px-2 text-xs whitespace-nowrap">
                            <div className="flex items-center gap-1 flex-nowrap whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md font-bold text-[10px] shrink-0 ${getAssetStateBadge(
                                  item.assetState
                                )}`}
                              >
                                {item.assetState || 'InStock'}
                              </span>
                              {item.substate && (
                                <span
                                  className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-white dark:bg-[#252525] text-[#475569] dark:text-[#CBD5E1] border border-[#EAE7DF] dark:border-[#333333] whitespace-nowrap shrink-0"
                                  title={item.substate}
                                >
                                  {item.substate}
                                </span>
                              )}
                            </div>
                          </td>
                        )}

                        {/* Location */}
                        {visibleAllAssetCols.includes('assetLocation') && (
                          <td className="py-1.5 px-2 text-xs text-[#475569] dark:text-[#94A3B8] font-medium">
                            <div className="truncate" title={item.assetLocation}>
                              {item.assetLocation || '-'}
                            </div>
                          </td>
                        )}

                        {visibleAllAssetCols.includes('assignedTo') && (
                          <td className="py-1.5 px-2 text-xs text-[#475569] dark:text-[#94A3B8] truncate">
                            {item.assignedTo || '-'}
                          </td>
                        )}

                        {visibleAllAssetCols.includes('assetDescription') && (
                          <td className="py-1.5 px-2 text-xs text-[#475569] dark:text-[#94A3B8] truncate">
                            {item.assetDescription || '-'}
                          </td>
                        )}

                        {visibleAllAssetCols.includes('assetType') && (
                          <td className="py-1.5 px-2 text-xs text-[#475569] dark:text-[#94A3B8] truncate">
                            {item.assetType || '-'}
                          </td>
                        )}

                        {visibleAllAssetCols.includes('subAssetType') && (
                          <td className="py-1.5 px-2 text-xs text-[#475569] dark:text-[#94A3B8] truncate">
                            {item.subAssetType || '-'}
                          </td>
                        )}

                        {visibleAllAssetCols.includes('assetRegion') && (
                          <td className="py-1.5 px-2 text-xs text-[#475569] dark:text-[#94A3B8] truncate">
                            {item.assetRegion || '-'}
                          </td>
                        )}

                        {visibleAllAssetCols.includes('stockroomName') && (
                          <td className="py-1.5 px-2 text-xs text-[#475569] dark:text-[#94A3B8] truncate">
                            {item.stockroomName || '-'}
                          </td>
                        )}

                        {visibleAllAssetCols.includes('rfidEpc') && (
                          <td className="py-1.5 px-2 text-xs font-mono text-[#475569] dark:text-[#94A3B8] truncate">
                            {item.rfidEpc || '-'}
                          </td>
                        )}

                        {visibleAllAssetCols.includes('taggedDate') && (
                          <td className="py-1.5 px-2 text-xs text-[#475569] dark:text-[#94A3B8] whitespace-nowrap">
                            {item.taggedDate ? item.taggedDate.replace('T', ' ').slice(0, 19) : '-'}
                          </td>
                        )}

                        {visibleAllAssetCols.includes('serviceRequest') && (
                          <td className="py-1.5 px-2 text-xs text-[#475569] dark:text-[#94A3B8] truncate">
                            {item.serviceRequest || '-'}
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Column Totals Bar (Green for IN, Red for OUT) - Movements Tab Only */}
          {isMovementsTab && (
            <div className="px-3 py-1 border-t border-[#EAE7DF]/70 dark:border-[#2C2C2C] bg-[#FAF9F6]/80 dark:bg-[#232323] flex items-center justify-between text-xs shrink-0">
              {/* Left: Total IN (Green) */}
              <div className="flex items-center gap-1.5">
                <div className="w-5 h-5 rounded-md bg-[#ECFDF5] dark:bg-[#064E3B]/40 flex items-center justify-center text-[#059669] dark:text-[#34D399] shrink-0">
                  <ArrowDownLeft className="w-3.5 h-3.5 stroke-[2.5]" />
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8] uppercase tracking-wider">
                    Total IN:
                  </span>
                  <span className="text-xs sm:text-sm font-extrabold text-[#059669] dark:text-[#34D399] tabular-nums">
                    {movementTotals.inCount}
                  </span>
                </div>
              </div>

              {/* Right: Total OUT (Red) */}
              <div className="flex items-center gap-1.5">
                <div className="flex items-baseline gap-1">
                  <span className="text-[10px] font-bold text-[#64748B] dark:text-[#94A3B8] uppercase tracking-wider">
                    Total OUT:
                  </span>
                  <span className="text-xs sm:text-sm font-extrabold text-[#DC2626] dark:text-[#F87171] tabular-nums">
                    {movementTotals.outCount}
                  </span>
                </div>
                <div className="w-5 h-5 rounded-md bg-[#FEF2F2] dark:bg-[#451A1A] flex items-center justify-center text-[#DC2626] dark:text-[#F87171] shrink-0">
                  <ArrowUpRight className="w-3.5 h-3.5 stroke-[2.5]" />
                </div>
              </div>
            </div>
          )}

          {/* Table Pagination Footer with Numbered Pages (1, 2, 3...) */}
          <div className="px-3 py-2 border-t border-[#EAE7DF]/70 dark:border-[#2C2C2C] bg-[#FAF9F6]/80 dark:bg-[#232323] flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] sm:text-xs text-[#666666] dark:text-[#A0A0A0] shrink-0">
            <div>
              <span>
                Showing{' '}
                <strong className="text-[#171717] dark:text-[#EDEDED]">
                  {displayStart}
                </strong>{' '}
                to{' '}
                <strong className="text-[#171717] dark:text-[#EDEDED]">
                  {displayEnd}
                </strong>{' '}
                of{' '}
                <strong className="text-[#171717] dark:text-[#EDEDED]">
                  {totalRecords}
                </strong>{' '}
                records
              </span>
            </div>

            <div className="flex items-center gap-1">
              {/* Previous Button */}
              <TooltipTop content="Previous page" disabled={activePage === 1 || isAll}>
                <button
                  type="button"
                  onClick={() => setActivePage((p) => Math.max(1, p - 1))}
                  disabled={activePage === 1 || isAll}
                  className="w-6 h-6 flex items-center justify-center rounded-lg border border-[#EAE7DF] dark:border-[#333333] bg-white dark:bg-[#181818] text-[#171717] dark:text-[#EDEDED] hover:bg-[#171717] hover:text-white dark:hover:bg-white dark:hover:text-[#171717] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              </TooltipTop>

              {/* Numbered Page Buttons: 1, 2, 3... */}
              {getPageNumbers().map((page, idx) => {
                if (page === '...') {
                  return (
                    <span
                      key={`ellipsis-${idx}`}
                      className="px-1 text-[11px] text-[#99958D] font-bold select-none"
                    >
                      ...
                    </span>
                  )
                }

                const pageNum = Number(page)
                const isActive = pageNum === activePage

                return (
                  <button
                    key={`page-${pageNum}`}
                    type="button"
                    onClick={() => !isAll && setActivePage(pageNum)}
                    disabled={isAll}
                    className={`min-w-6 h-6 px-1.5 flex items-center justify-center rounded-lg text-xs font-semibold select-none transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#171717] dark:bg-white text-white dark:text-[#171717] font-bold shadow-xs'
                        : 'border border-[#EAE7DF] dark:border-[#333333] bg-white dark:bg-[#181818] text-[#666666] dark:text-[#A0A0A0] hover:text-[#171717] dark:hover:text-white hover:border-[#171717]/40 dark:hover:border-white/40'
                    }`}
                  >
                    {pageNum}
                  </button>
                )
              })}

              {/* Next Button */}
              <TooltipTop content="Next page" disabled={activePage >= totalPages || isAll}>
                <button
                  type="button"
                  onClick={() =>
                    setActivePage((p) => Math.min(totalPages, p + 1))
                  }
                  disabled={activePage >= totalPages || isAll}
                  className="w-6 h-6 flex items-center justify-center rounded-lg border border-[#EAE7DF] dark:border-[#333333] bg-white dark:bg-[#181818] text-[#171717] dark:text-[#EDEDED] hover:bg-[#171717] hover:text-white dark:hover:bg-white dark:hover:text-[#171717] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </TooltipTop>
            </div>
          </div>
        </div>
      </div>

      {/* Asset 360° Detail Modal */}
      <AssetDetailModal
        isOpen={isDetailOpen}
        isLoading={isDetailLoading}
        error={detailError}
        asset={selectedAssetDetail}
        onClose={() => setIsDetailOpen(false)}
        getAssetStateBadge={getAssetStateBadge}
      />

      <ExportExcelModal
        isOpen={isExportFiltersOpen}
        onClose={() => setIsExportFiltersOpen(false)}
        onDownload={handleExportExcel}
        isMovementsTab={isMovementsTab}
        isExportingExcel={isExportingExcel}
        hasData={hasData}
        exportMoveFilter={exportMoveFilter}
        setExportMoveFilter={setExportMoveFilter}
        exportFromDate={exportFromDate}
        setExportFromDate={setExportFromDate}
        exportToDate={exportToDate}
        setExportToDate={setExportToDate}
        enableTimeFilter={enableTimeFilter}
        setEnableTimeFilter={setEnableTimeFilter}
        exportFromTime={exportFromTime}
        setExportFromTime={setExportFromTime}
        exportToTime={exportToTime}
        setExportToTime={setExportToTime}
        exportStateFilter={exportStateFilter}
        setExportStateFilter={setExportStateFilter}
        exportSubstateFilter={exportSubstateFilter}
        setExportSubstateFilter={setExportSubstateFilter}
        stateOptions={exportFilterOptions.states}
        substateOptions={exportFilterOptions.substates}
        availableExportColumns={availableExportColumns}
        selectedExportColumns={selectedExportColumns}
        onToggleExportColumn={toggleExportColumn}
        activeFilterCount={activeExportFilterCount}
        onResetFilters={resetExportFilters}
      />
    </div>
  )
}
