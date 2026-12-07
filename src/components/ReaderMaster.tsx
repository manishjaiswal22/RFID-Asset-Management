import React, { useState, useEffect, useCallback, useMemo } from 'react'
import {
  Radio,
  Building2,
  Plus,
  Search,
  Pencil,
  X,
  Loader2,
  ChevronLeft,
  ChevronRight
} from 'lucide-react'
import { Toast, type ToastNotification } from './Toast'
import { TooltipTop } from './Tooltip'
import StoreFilter, { type StoreItem } from './StoreFilter'
import { readerService } from '../services/readerService'
import { authService } from '../services/authService'
import { getStockroomKeywords } from '../utils/stockroomSearch'
import { useDebounce } from '../utils/useDebounce'
import type {
  ReaderConfigItem,
  ReaderStockroomOption,
  ReaderSummary
} from '../types/reader'

export const ReaderMaster: React.FC = () => {
  const currentUser = authService.getUser()
  const isAdmin = !currentUser?.stockroomId

  const [readers, setReaders] = useState<ReaderConfigItem[]>([])
  const [summary, setSummary] = useState<ReaderSummary>({
    totalReaders: 0,
    configuredStockrooms: 0
  })
  const [stockrooms, setStockrooms] = useState<ReaderStockroomOption[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const [searchQuery, setSearchQuery] = useState('')
  const debouncedSearch = useDebounce(searchQuery, 300)
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [totalRecords, setTotalRecords] = useState(0)
  const [totalPages, setTotalPages] = useState(1)

  const [notification, setNotification] = useState<ToastNotification | null>(null)
  const showNotification = useCallback(
    (type: 'success' | 'error' | 'warning' | 'info', message: string) => {
      setNotification({ type, message })
      setTimeout(() => {
        setNotification((prev) => (prev?.message === message ? null : prev))
      }, 4000)
    },
    []
  )

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingReader, setEditingReader] = useState<ReaderConfigItem | null>(null)
  const [formStockroomId, setFormStockroomId] = useState<number>(0)
  const [formReaderMac, setFormReaderMac] = useState('')
  const [formReaderIp, setFormReaderIp] = useState('')
  const [formAntenna, setFormAntenna] = useState<string>('1')
  const [isSaving, setIsSaving] = useState(false)

  const stockroomFilterItems = useMemo<StoreItem[]>(
    () =>
      stockrooms.map((s) => ({
        id: String(s.stockroomId),
        storeCode: `SR-${s.stockroomId}`,
        name: s.stockroomName,
        location: s.stockroomName,
        keywords: getStockroomKeywords(s.stockroomName, s.stockroomId)
      })),
    [stockrooms]
  )

  const fetchReaders = useCallback(async () => {
    setIsLoading(true)
    try {
      const res = await readerService.getReaders({
        search: debouncedSearch || undefined,
        page: currentPage,
        pageSize
      })
      setReaders(res.readers || [])
      if (res.summary) setSummary(res.summary)
      if (res.pagination) {
        setTotalRecords(res.pagination.totalRecords)
        setTotalPages(Math.max(1, res.pagination.totalPages))
      }
    } catch (err: any) {
      showNotification('error', err?.message || 'Failed to load reader configurations.')
    } finally {
      setIsLoading(false)
    }
  }, [debouncedSearch, currentPage, pageSize, showNotification])

  useEffect(() => {
    fetchReaders()
  }, [fetchReaders])

  useEffect(() => {
    setCurrentPage(1)
  }, [debouncedSearch])

  useEffect(() => {
    readerService
      .getStockrooms()
      .then((list) => {
        setStockrooms(list || [])
      })
      .catch(() => {})
  }, [])

  const openAddModal = () => {
    setEditingReader(null)
    setFormStockroomId(
      !isAdmin && currentUser?.stockroomId
        ? currentUser.stockroomId
        : stockrooms[0]?.stockroomId || 0
    )
    setFormReaderMac('')
    setFormReaderIp('')
    setFormAntenna('1')
    setIsModalOpen(true)
  }

  const openEditModal = (item: ReaderConfigItem) => {
    setEditingReader(item)
    setFormStockroomId(item.stockroomId || stockrooms[0]?.stockroomId || 0)
    setFormReaderMac(item.readerMac || '')
    setFormReaderIp(item.readerIp && item.readerIp !== 'N/A' ? item.readerIp : '')
    setFormAntenna(item.readerAntenna != null ? String(item.readerAntenna) : '')
    setIsModalOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formReaderMac.trim()) {
      showNotification('warning', 'Reader MAC address is required.')
      return
    }
    if (!formStockroomId) {
      showNotification('warning', 'Please select a stockroom.')
      return
    }

    const antennaNum = formAntenna.trim() === '' ? null : parseInt(formAntenna, 10)
    if (formAntenna.trim() !== '' && isNaN(antennaNum as number)) {
      showNotification('warning', 'Antenna must be a valid number.')
      return
    }

    setIsSaving(true)
    try {
      const payload = {
        stockroomId: formStockroomId,
        readerMac: formReaderMac.trim(),
        readerIp: formReaderIp.trim() || null,
        readerAntenna: antennaNum
      }
      const res = editingReader
        ? await readerService.updateReader(editingReader.readerConfigId, payload)
        : await readerService.createReader(payload)

      if (res.success) {
        showNotification('success', res.message || 'Saved successfully.')
        setIsModalOpen(false)
        fetchReaders()
      } else {
        showNotification('error', res.message || 'Operation failed.')
      }
    } catch (err: any) {
      showNotification('error', err?.message || 'Failed to save reader configuration.')
    } finally {
      setIsSaving(false)
    }
  }

  const displayStart = totalRecords === 0 ? 0 : (currentPage - 1) * pageSize + 1
  const displayEnd = Math.min(currentPage * pageSize, totalRecords)

  const getPageNumbers = () => {
    if (totalPages <= 1) return [1]
    const pages: (number | string)[] = []
    if (totalPages <= 5) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i)
      }
    } else {
      if (currentPage <= 3) {
        pages.push(1, 2, 3, 4, '...', totalPages)
      } else if (currentPage >= totalPages - 2) {
        pages.push(1, '...', totalPages - 3, totalPages - 2, totalPages - 1, totalPages)
      } else {
        pages.push(1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages)
      }
    }
    return pages
  }

  return (
    <div className="w-full min-h-[calc(100vh-140px)] flex flex-col space-y-4">
      <Toast notification={notification} onClose={() => setNotification(null)} />

      {/* Header Bar (Matching Stockroom Master / User Master) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-lg sm:text-xl font-bold text-[#171717] dark:text-[#EDEDED] tracking-tight">
          Reader Master
        </h1>

        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-white dark:bg-[#1E1E1E] border border-[#EAE7DF] dark:border-[#333333] text-xs font-semibold text-[#171717] dark:text-[#EDEDED] shadow-2xs tabular-nums">
            <Radio className="w-3.5 h-3.5 text-[#1D63ED] dark:text-[#60A5FA]" />
            <span>Total: {summary.totalReaders}</span>
          </span>

          <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-[#ECFDF5] dark:bg-[#064E3B]/40 border border-[#A7F3D0]/70 dark:border-[#047857]/50 text-xs font-semibold text-[#059669] dark:text-[#34D399] tabular-nums">
            <Building2 className="w-3.5 h-3.5" />
            <span>Stockrooms: {summary.configuredStockrooms}</span>
          </span>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-1.5 h-8.5 px-4 rounded-xl bg-[#171717] hover:bg-[#2E2E2E] dark:bg-white dark:hover:bg-[#E5E5E5] text-white dark:text-[#171717] text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Reader</span>
          </button>
        </div>
      </div>

      {/* Data Table Card */}
      <div className="bg-white dark:bg-[#1E1E1E] rounded-2xl border border-[#EAE7DF] dark:border-[#2C2C2C] shadow-2xs overflow-hidden flex flex-col">
        {/* Toolbar */}
        <div className="px-4 py-3 border-b border-[#EAE7DF]/70 dark:border-[#2C2C2C] bg-[#FAF9F6]/80 dark:bg-[#232323] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="relative w-full sm:max-w-xs">
            <Search className="w-3.5 h-3.5 text-[#99958D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search MAC, stockroom, antenna..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-8.5 pl-8.5 pr-7 text-xs bg-white dark:bg-[#181818] rounded-xl border border-[#EAE7DF] dark:border-[#333333] outline-none focus:border-[#1D63ED] text-[#171717] dark:text-[#EDEDED] placeholder-[#99958D]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#99958D] hover:text-[#171717] dark:hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
            <span>Rows:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value))
                setCurrentPage(1)
              }}
              className="h-8 px-2 text-xs bg-white dark:bg-[#181818] border border-[#EAE7DF] dark:border-[#333333] rounded-xl text-[#171717] dark:text-[#EDEDED] outline-none cursor-pointer"
            >
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="w-full min-w-0">
          <table className="w-full table-fixed text-left border-collapse text-xs [overflow-wrap:anywhere]">
            <colgroup>
              <col className="w-14" />
              <col />
              <col className="w-[22%]" />
              <col className="w-[18%]" />
              <col className="w-22" />
            </colgroup>
            <thead>
              <tr className="bg-[#F4F7FB] dark:bg-[#252830] border-b border-[#EAE7DF] dark:border-[#2C2C2C]">
                <th className="py-2 px-3 text-[10px] font-bold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                  ID
                </th>
                <th className="py-2 px-3 text-[10px] font-bold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                  Stockroom
                </th>
                <th className="py-2 px-3 text-[10px] font-bold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                  Reader MAC
                </th>
                <th className="py-2 px-3 text-[10px] font-bold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
                  Reader IP
                </th>
                <th className="py-2 px-3 text-[10px] font-bold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8] text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody
              className={`divide-y divide-[#EAE7DF]/60 dark:divide-[#2C2C2C] transition-opacity duration-200 ${
                isLoading ? 'opacity-50' : 'opacity-100'
              }`}
            >
              {readers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-[#99958D]">
                    {isLoading ? (
                      <div className="inline-flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-[#1D63ED]" />
                        <span>Loading reader configurations...</span>
                      </div>
                    ) : (
                      'No reader configurations found.'
                    )}
                  </td>
                </tr>
              ) : (
                readers.map((item, idx) => (
                  <tr
                    key={item.readerConfigId}
                    className={`transition-colors ${
                      idx % 2 === 0
                        ? 'bg-white dark:bg-[#1E1E1E]'
                        : 'bg-[#F9F8F5] dark:bg-[#181818]'
                    } hover:bg-[#F3F0E6] dark:hover:bg-[#252525]`}
                  >
                    <td className="py-2 px-3 font-mono font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      #{item.readerConfigId}
                    </td>
                    <td className="py-2 px-3 font-semibold text-[#171717] dark:text-[#EDEDED]">
                      {item.stockroomName || '-'}
                    </td>
                    <td className="py-2 px-3 font-mono font-bold text-[#1D63ED] dark:text-[#60A5FA]">
                      {item.readerMac}
                    </td>
                    <td className="py-2 px-3 font-mono text-[#475569] dark:text-[#CBD5E1]">
                      {item.readerIp || 'N/A'}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        title="Edit reader configuration"
                        aria-label="Edit reader configuration"
                        className="inline-flex items-center justify-center p-1.5 rounded-lg text-[#64748B] dark:text-[#94A3B8] hover:text-[#1D63ED] dark:hover:text-[#60A5FA] hover:bg-[#EFF6FF] dark:hover:bg-[#1E3A8A]/30 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Table Pagination Footer */}
        <div className="px-3 py-2 border-t border-[#EAE7DF]/70 dark:border-[#2C2C2C] bg-[#FAF9F6]/80 dark:bg-[#232323] flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] sm:text-xs text-[#666666] dark:text-[#A0A0A0] shrink-0">
          <div>
            <span>
              Showing{' '}
              <strong className="text-[#171717] dark:text-[#EDEDED]">
                {totalRecords === 0 ? 0 : displayStart}
              </strong>{' '}
              to{' '}
              <strong className="text-[#171717] dark:text-[#EDEDED]">{displayEnd}</strong> of{' '}
              <strong className="text-[#171717] dark:text-[#EDEDED]">{totalRecords}</strong> records
            </span>
          </div>

          <div className="flex items-center gap-1">
            <TooltipTop content="Previous page" disabled={currentPage === 1}>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="w-7 h-7 flex items-center justify-center rounded-xl border border-[#EAE7DF] dark:border-[#333333] bg-white dark:bg-[#181818] text-[#171717] dark:text-[#EDEDED] hover:bg-[#171717] hover:text-white dark:hover:bg-white dark:hover:text-[#171717] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </TooltipTop>

            {getPageNumbers().map((pageNum, idx) => {
              if (pageNum === '...') {
                return (
                  <span key={`ellipsis-${idx}`} className="px-1 text-[#99958D]">
                    ...
                  </span>
                )
              }
              const isActive = currentPage === pageNum
              return (
                <button
                  key={`page-${pageNum}`}
                  type="button"
                  onClick={() => setCurrentPage(Number(pageNum))}
                  className={`min-w-7 h-7 px-2 flex items-center justify-center rounded-xl text-xs font-semibold select-none transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#171717] text-white dark:bg-white dark:text-[#171717]'
                      : 'border border-[#EAE7DF] dark:border-[#333333] bg-white dark:bg-[#181818] text-[#171717] dark:text-[#EDEDED] hover:bg-[#F3F1EA] dark:hover:bg-[#2C2C2C]'
                  }`}
                >
                  {pageNum}
                </button>
              )
            })}

            <TooltipTop content="Next page" disabled={currentPage >= totalPages}>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                className="w-7 h-7 flex items-center justify-center rounded-xl border border-[#EAE7DF] dark:border-[#333333] bg-white dark:bg-[#181818] text-[#171717] dark:text-[#EDEDED] hover:bg-[#171717] hover:text-white dark:hover:bg-white dark:hover:text-[#171717] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </TooltipTop>
          </div>
        </div>
      </div>

      {/* Add / Edit Reader Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#1E1E1E] rounded-2xl border border-[#EAE7DF] dark:border-[#2C2C2C] shadow-2xl overflow-visible"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[#EAE7DF]/70 dark:border-[#2C2C2C] bg-[#FAF9F6] dark:bg-[#232323] rounded-t-2xl flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-[#1D63ED]" />
                <h3 className="text-sm font-bold text-[#171717] dark:text-[#EDEDED]">
                  {editingReader ? 'Edit Reader Configuration' : 'Add Reader Configuration'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-[#99958D] hover:text-[#171717] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] mb-1">
                  Stockroom *
                </label>
                <StoreFilter
                  currentUser={currentUser}
                  stores={stockroomFilterItems}
                  selectedStore={formStockroomId ? String(formStockroomId) : ''}
                  onStoreChange={(storeId) => setFormStockroomId(Number(storeId) || 0)}
                  allowAll={false}
                  fullWidth
                  disabled={!isAdmin && Boolean(currentUser?.stockroomId)}
                  placeholder="Select Stockroom"
                />
              </div>

              <div>
                <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] mb-1">
                  Reader MAC Address *
                </label>
                <input
                  type="text"
                  placeholder="e.g. 84:24:8D:FC:C7:8D"
                  value={formReaderMac}
                  onChange={(e) => setFormReaderMac(e.target.value)}
                  className="w-full h-9 px-3 text-xs font-mono bg-white dark:bg-[#181818] border border-[#EAE7DF] dark:border-[#333333] rounded-xl text-[#171717] dark:text-[#EDEDED] outline-none focus:border-[#1D63ED]"
                  required
                />
              </div>

              <div>
                <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] mb-1">
                  Reader IP Address
                </label>
                <input
                  type="text"
                  placeholder="e.g. 10.153.31.200"
                  value={formReaderIp}
                  onChange={(e) => setFormReaderIp(e.target.value)}
                  className="w-full h-9 px-3 text-xs font-mono bg-white dark:bg-[#181818] border border-[#EAE7DF] dark:border-[#333333] rounded-xl text-[#171717] dark:text-[#EDEDED] outline-none focus:border-[#1D63ED]"
                />
              </div>

              <div>
                <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] mb-1">
                  Reader Antenna
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder="e.g. 1"
                  value={formAntenna}
                  onChange={(e) => setFormAntenna(e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-white dark:bg-[#181818] border border-[#EAE7DF] dark:border-[#333333] rounded-xl text-[#171717] dark:text-[#EDEDED] outline-none focus:border-[#1D63ED]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="h-9 px-4 rounded-xl border border-[#EAE7DF] dark:border-[#333333] text-xs font-semibold text-[#475569] dark:text-[#CBD5E1] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="h-9 px-4 rounded-xl bg-[#1D63ED] hover:bg-[#1553CC] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingReader ? 'Update Reader' : 'Save Reader'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
