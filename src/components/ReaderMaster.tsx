import React, { useState, useEffect, useCallback } from 'react'
import {
  Radio,
  Building2,
  Plus,
  Search,
  Edit2,
  X,
  Loader2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Check
} from 'lucide-react'
import { Toast, type ToastNotification } from './Toast'
import { readerService } from '../services/readerService'
import { authService } from '../services/authService'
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
  const [formAntenna, setFormAntenna] = useState<string>('1')
  const [isSaving, setIsSaving] = useState(false)
  const [isStockroomMenuOpen, setIsStockroomMenuOpen] = useState(false)
  const [stockroomSearch, setStockroomSearch] = useState('')
  const stockroomMenuRef = React.useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isStockroomMenuOpen) return
    const handleOutside = (e: MouseEvent) => {
      if (stockroomMenuRef.current && !stockroomMenuRef.current.contains(e.target as Node)) {
        setIsStockroomMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [isStockroomMenuOpen])

  const filteredStockrooms = stockrooms.filter((s) =>
    !stockroomSearch.trim()
      ? true
      : s.stockroomName.toLowerCase().includes(stockroomSearch.trim().toLowerCase())
  )
  const selectedStockroomLabel =
    stockrooms.find((s) => s.stockroomId === formStockroomId)?.stockroomName || ''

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
    setFormAntenna('1')
    setIsModalOpen(true)
  }

  const openEditModal = (item: ReaderConfigItem) => {
    setEditingReader(item)
    setFormStockroomId(item.stockroomId || stockrooms[0]?.stockroomId || 0)
    setFormReaderMac(item.readerMac || '')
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

  return (
    <div className="w-full min-h-[calc(100vh-140px)] flex flex-col space-y-4">
      <Toast notification={notification} onClose={() => setNotification(null)} />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[#171717] dark:text-[#EDEDED] tracking-tight flex items-center gap-2">
            <Radio className="w-5 h-5 text-[#1D63ED]" />
            <span>Reader Master</span>
          </h1>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-0.5">
            Configure RFID reader MAC addresses, antennas, and stockroom mappings
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-xl bg-[#1D63ED] hover:bg-[#1553CC] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add Reader</span>
        </button>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="bg-white dark:bg-[#1E1E1E] rounded-2xl border border-[#EAE7DF] dark:border-[#2C2C2C] p-4 flex items-center justify-between shadow-2xs">
          <div>
            <p className="text-xs font-semibold text-[#1D63ED] dark:text-[#60A5FA]">
              Total Readers
            </p>
            <p className="text-2xl font-bold text-[#171717] dark:text-[#EDEDED] mt-1 tabular-nums">
              {summary.totalReaders}
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-[#F0F6FF] dark:bg-[#132238] flex items-center justify-center text-[#1D63ED] dark:text-[#60A5FA]">
            <Radio className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#1E1E1E] rounded-2xl border border-[#EAE7DF] dark:border-[#2C2C2C] p-4 flex items-center justify-between shadow-2xs">
          <div>
            <p className="text-xs font-semibold text-[#059669] dark:text-[#34D399]">
              Configured Stockrooms
            </p>
            <p className="text-2xl font-bold text-[#171717] dark:text-[#EDEDED] mt-1 tabular-nums">
              {summary.configuredStockrooms}
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-[#ECFDF5] dark:bg-[#064E3B]/40 flex items-center justify-center text-[#059669] dark:text-[#34D399]">
            <Building2 className="w-5 h-5" />
          </div>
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
              <col className="w-[28%]" />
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
                <th className="py-2 px-3 text-[10px] font-bold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8] text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE7DF]/60 dark:divide-[#2C2C2C]">
              {isLoading ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-[#99958D]">
                    <div className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[#1D63ED]" />
                      <span>Loading reader configurations...</span>
                    </div>
                  </td>
                </tr>
              ) : readers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-[#99958D]">
                    No reader configurations found.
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
                    <td className="py-2 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        title="Edit reader configuration"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#EAE7DF] dark:border-[#333333] bg-white dark:bg-[#1E1E1E] text-[#171717] dark:text-[#EDEDED] hover:border-[#1D63ED] hover:text-[#1D63ED] transition-colors cursor-pointer"
                      >
                        <Edit2 className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-4 py-2.5 border-t border-[#EAE7DF]/70 dark:border-[#2C2C2C] bg-[#FAF9F6]/80 dark:bg-[#232323] flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
          <span>
            Showing <strong className="text-[#171717] dark:text-[#EDEDED]">{displayStart}</strong> to{' '}
            <strong className="text-[#171717] dark:text-[#EDEDED]">{displayEnd}</strong> of{' '}
            <strong className="text-[#171717] dark:text-[#EDEDED]">{totalRecords}</strong> readers
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="w-7 h-7 flex items-center justify-center rounded-lg border border-[#EAE7DF] dark:border-[#333333] bg-white dark:bg-[#181818] disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 font-semibold text-[#171717] dark:text-[#EDEDED]">
              {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="w-7 h-7 flex items-center justify-center rounded-lg border border-[#EAE7DF] dark:border-[#333333] bg-white dark:bg-[#181818] disabled:opacity-30 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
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
              <div ref={stockroomMenuRef} className="relative">
                <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] mb-1">
                  Stockroom *
                </label>
                <button
                  type="button"
                  disabled={!isAdmin && Boolean(currentUser?.stockroomId)}
                  onClick={() => {
                    setIsStockroomMenuOpen((prev) => !prev)
                    setStockroomSearch('')
                  }}
                  className={`w-full h-9 px-3 bg-white dark:bg-[#181818] border rounded-xl flex items-center justify-between gap-2 text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                    isStockroomMenuOpen
                      ? 'border-[#1D63ED] ring-2 ring-[#1D63ED]/15'
                      : 'border-[#EAE7DF] dark:border-[#333333] hover:border-[#CBD5E1] dark:hover:border-[#444444]'
                  }`}
                >
                  <span
                    className={`truncate ${
                      selectedStockroomLabel
                        ? 'text-[#171717] dark:text-[#EDEDED]'
                        : 'text-[#99958D]'
                    }`}
                  >
                    {selectedStockroomLabel || 'Select Stockroom'}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[#94A3B8] shrink-0 transition-transform duration-150 ${
                      isStockroomMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isStockroomMenuOpen && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 bg-white dark:bg-[#1C1C1C] border border-[#EAE7DF] dark:border-[#333333] rounded-xl shadow-xl z-50 overflow-hidden">
                    <div className="p-2 border-b border-[#EAE7DF]/70 dark:border-[#2C2C2C] bg-[#FAF9F6] dark:bg-[#232323]">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-[#99958D] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          autoFocus
                          placeholder="Search stockroom..."
                          value={stockroomSearch}
                          onChange={(e) => setStockroomSearch(e.target.value)}
                          className="w-full h-7.5 pl-8 pr-7 text-xs bg-white dark:bg-[#181818] border border-[#EAE7DF] dark:border-[#333333] rounded-lg text-[#171717] dark:text-[#EDEDED] placeholder-[#99958D] outline-none focus:border-[#1D63ED]"
                        />
                        {stockroomSearch && (
                          <button
                            type="button"
                            onClick={() => setStockroomSearch('')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-[#99958D] hover:text-[#171717] dark:hover:text-white cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="max-h-52 overflow-y-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                      {filteredStockrooms.length === 0 ? (
                        <div className="px-3 py-3 text-center text-xs text-[#99958D]">
                          No matching stockrooms
                        </div>
                      ) : (
                        filteredStockrooms.map((s) => {
                          const active = s.stockroomId === formStockroomId
                          return (
                            <button
                              key={s.stockroomId}
                              type="button"
                              onClick={() => {
                                setFormStockroomId(s.stockroomId)
                                setIsStockroomMenuOpen(false)
                                setStockroomSearch('')
                              }}
                              className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                active
                                  ? 'bg-[#E0F2FE] dark:bg-[#0284C7]/25 text-[#0369A1] dark:text-[#38BDF8] font-semibold'
                                  : 'text-[#475569] dark:text-[#CBD5E1] hover:bg-[#FAF9F6] dark:hover:bg-[#252525]'
                              }`}
                            >
                              <span className="truncate">{s.stockroomName}</span>
                              {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                            </button>
                          )
                        })
                      )}
                    </div>
                  </div>
                )}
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
