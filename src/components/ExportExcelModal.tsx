import React, { useState, useEffect, useRef, useMemo } from 'react'
import DateTimePicker from 'react-datetime-picker'
import 'react-datetime-picker/dist/DateTimePicker.css'
import 'react-calendar/dist/Calendar.css'
import 'react-clock/dist/Clock.css'
import {
  X,
  FileSpreadsheet,
  Calendar,
  Search,
  ChevronDown,
  Check,
  RotateCcw
} from 'lucide-react'

interface ExportExcelModalProps {
  isOpen: boolean
  onClose: () => void
  onDownload: () => void
  isMovementsTab: boolean
  isExportingExcel: boolean
  hasData: boolean
  exportMoveFilter: '' | 'IN' | 'OUT'
  setExportMoveFilter: (val: '' | 'IN' | 'OUT') => void
  exportFromDate: string
  setExportFromDate: (val: string) => void
  exportToDate: string
  setExportToDate: (val: string) => void
  exportStateFilter: string
  setExportStateFilter: (val: string) => void
  exportSubstateFilter: string
  setExportSubstateFilter: (val: string) => void
  stateOptions: string[]
  substateOptions: string[]
  activeFilterCount: number
  onResetFilters: () => void
}

interface SearchableSelectProps {
  label: string
  placeholder: string
  allLabel: string
  value: string
  options: string[]
  onChange: (val: string) => void
}

const SearchableSelect: React.FC<SearchableSelectProps> = ({
  label,
  placeholder,
  allLabel,
  value,
  options,
  onChange
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const [query, setQuery] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isOpen) return
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [isOpen])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter((opt) => opt.toLowerCase().includes(q))
  }, [options, query])

  return (
    <div ref={containerRef} className="relative">
      <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] mb-1">
        {label}
      </label>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full h-9 px-3 bg-white dark:bg-[#181818] border border-[#EAE7DF] dark:border-[#333333] hover:border-[#CBD5E1] dark:hover:border-[#444444] rounded-xl flex items-center justify-between gap-2 text-xs font-medium text-[#171717] dark:text-[#EDEDED] transition-colors cursor-pointer"
      >
        <span className="truncate">{value || allLabel}</span>
        <div className="flex items-center gap-1 shrink-0">
          {value && (
            <span
              onClick={(e) => {
                e.stopPropagation()
                onChange('')
                setQuery('')
              }}
              className="p-0.5 rounded-full hover:bg-[#EAE7DF] dark:hover:bg-[#333333] text-[#99958D] hover:text-[#171717] dark:hover:text-white"
              title={`Clear ${label}`}
            >
              <X className="w-3 h-3" />
            </span>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 text-[#94A3B8] transition-transform duration-150 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </div>
      </button>

      {isOpen && (
        <div className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-[#1C1C1C] border border-[#EAE7DF] dark:border-[#333333] rounded-xl shadow-xl z-50 overflow-hidden">
          <div className="p-2 border-b border-[#EAE7DF]/70 dark:border-[#2C2C2C] bg-[#FAF9F6] dark:bg-[#232323]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#99958D] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoFocus
                placeholder={placeholder}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full h-7.5 pl-8 pr-7 text-xs bg-white dark:bg-[#181818] border border-[#EAE7DF] dark:border-[#333333] rounded-lg text-[#171717] dark:text-[#EDEDED] placeholder-[#99958D] outline-none focus:border-[#1D63ED]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#99958D] hover:text-[#171717] dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-44 overflow-y-auto py-1 [scrollbar-width:thin]">
            <button
              type="button"
              onClick={() => {
                onChange('')
                setQuery('')
                setIsOpen(false)
              }}
              className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between cursor-pointer transition-colors ${
                value === ''
                  ? 'bg-[#E0F2FE] dark:bg-[#0284C7]/25 text-[#0369A1] dark:text-[#38BDF8] font-semibold'
                  : 'text-[#475569] dark:text-[#CBD5E1] hover:bg-[#FAF9F6] dark:hover:bg-[#252525]'
              }`}
            >
              <span>{allLabel}</span>
              {value === '' && <Check className="w-3.5 h-3.5 shrink-0" />}
            </button>

            {filtered.length === 0 ? (
              <p className="px-3 py-2.5 text-xs text-[#99958D] text-center">No matches found</p>
            ) : (
              filtered.map((opt) => {
                const selected = value === opt
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      onChange(opt)
                      setQuery('')
                      setIsOpen(false)
                    }}
                    className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between cursor-pointer transition-colors ${
                      selected
                        ? 'bg-[#E0F2FE] dark:bg-[#0284C7]/25 text-[#0369A1] dark:text-[#38BDF8] font-semibold'
                        : 'text-[#475569] dark:text-[#CBD5E1] hover:bg-[#FAF9F6] dark:hover:bg-[#252525]'
                    }`}
                  >
                    <span className="truncate">{opt}</span>
                    {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export const ExportExcelModal: React.FC<ExportExcelModalProps> = ({
  isOpen,
  onClose,
  onDownload,
  isMovementsTab,
  isExportingExcel,
  hasData,
  exportMoveFilter,
  setExportMoveFilter,
  exportFromDate,
  setExportFromDate,
  exportToDate,
  setExportToDate,
  exportStateFilter,
  setExportStateFilter,
  exportSubstateFilter,
  setExportSubstateFilter,
  stateOptions,
  substateOptions,
  activeFilterCount,
  onResetFilters
}) => {
  useEffect(() => {
    if (!isOpen) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', handleKey)
      document.body.style.overflow = ''
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#EAE7DF] dark:border-[#2C2C2C] shadow-2xl animate-in zoom-in-95 duration-150 overflow-visible"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#EAE7DF]/70 dark:border-[#2C2C2C] flex items-center justify-between bg-[#FAF9F6] dark:bg-[#232323] rounded-t-2xl">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#E6F4EA] dark:bg-[#064E3B]/40 text-[#00875A] dark:text-[#34D399] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4.5 h-4.5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#171717] dark:text-[#EDEDED]">
                Export to Excel
              </h3>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Exporting:{' '}
                <span className="font-semibold text-[#171717] dark:text-[#EDEDED]">
                  {isMovementsTab ? 'Asset Movements' : 'All Tagged Assets'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#1D63ED] dark:text-[#60A5FA] hover:bg-[#EFF6FF] dark:hover:bg-[#1E3A8A]/30 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-[#99958D] hover:text-[#171717] dark:hover:text-white hover:bg-[#EDEAE2] dark:hover:bg-[#2C2C2C] transition-colors cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {isMovementsTab && (
            <div>
              <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] mb-1.5">
                Move Direction
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { value: '', label: 'All' },
                    { value: 'IN', label: 'IN' },
                    { value: 'OUT', label: 'OUT' }
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setExportMoveFilter(opt.value)}
                    className={`h-8.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      exportMoveFilter === opt.value
                        ? 'bg-[#E0F2FE] dark:bg-[#0284C7]/25 text-[#0369A1] dark:text-[#38BDF8] border-[#BAE6FD] dark:border-[#0284C7]/50'
                        : 'bg-[#FAF9F6] dark:bg-[#181818] text-[#475569] dark:text-[#CBD5E1] border-[#EAE7DF] dark:border-[#333333] hover:bg-[#F1F5F9] dark:hover:bg-[#252525]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* React DateTime Picker */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] mb-1">
                From Date &amp; Time
              </label>
              <div className="react-dtp-wrapper flex items-center h-9 px-2.5 rounded-xl border border-[#EAE7DF] dark:border-[#333333] bg-white dark:bg-[#181818] text-xs text-[#171717] dark:text-[#EDEDED] focus-within:border-[#1D63ED]">
                <DateTimePicker
                  value={exportFromDate ? new Date(exportFromDate) : null}
                  onChange={(val) => {
                    if (!val) {
                      setExportFromDate('')
                      return
                    }
                    const pad = (n: number) => String(n).padStart(2, '0')
                    const formatted = `${val.getFullYear()}-${pad(val.getMonth() + 1)}-${pad(val.getDate())}T${pad(val.getHours())}:${pad(val.getMinutes())}`
                    setExportFromDate(formatted)
                  }}
                  format="dd-MM-yyyy hh:mm a"
                  calendarIcon={<Calendar className="w-3.5 h-3.5 text-[#64748B]" />}
                  clearIcon={<X className="w-3.5 h-3.5 text-[#94A3B8] hover:text-[#171717]" />}
                  className="w-full border-0 text-xs"
                  disableClock={false}
                />
              </div>
            </div>

            <div>
              <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] mb-1">
                To Date &amp; Time
              </label>
              <div className="react-dtp-wrapper flex items-center h-9 px-2.5 rounded-xl border border-[#EAE7DF] dark:border-[#333333] bg-white dark:bg-[#181818] text-xs text-[#171717] dark:text-[#EDEDED] focus-within:border-[#1D63ED]">
                <DateTimePicker
                  value={exportToDate ? new Date(exportToDate) : null}
                  onChange={(val) => {
                    if (!val) {
                      setExportToDate('')
                      return
                    }
                    const pad = (n: number) => String(n).padStart(2, '0')
                    const formatted = `${val.getFullYear()}-${pad(val.getMonth() + 1)}-${pad(val.getDate())}T${pad(val.getHours())}:${pad(val.getMinutes())}`
                    setExportToDate(formatted)
                  }}
                  format="dd-MM-yyyy hh:mm a"
                  calendarIcon={<Calendar className="w-3.5 h-3.5 text-[#64748B]" />}
                  clearIcon={<X className="w-3.5 h-3.5 text-[#94A3B8] hover:text-[#171717]" />}
                  className="w-full border-0 text-xs"
                  disableClock={false}
                />
              </div>
            </div>
          </div>

          {/* Searchable Asset State & Substate Dropdowns */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SearchableSelect
              label="Asset State"
              placeholder="Search asset state..."
              allLabel="All States"
              value={exportStateFilter}
              options={stateOptions}
              onChange={setExportStateFilter}
            />

            <SearchableSelect
              label="Asset Substate"
              placeholder="Search asset substate..."
              allLabel="All Substates"
              value={exportSubstateFilter}
              options={substateOptions}
              onChange={setExportSubstateFilter}
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#EAE7DF]/70 dark:border-[#2C2C2C] bg-[#FAF9F6] dark:bg-[#232323] rounded-b-2xl flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-xl border border-[#EAE7DF] dark:border-[#333333] bg-white dark:bg-[#1E1E1E] text-xs font-semibold text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F1F5F9] dark:hover:bg-[#2A2A2A] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!hasData || isExportingExcel}
            onClick={onDownload}
            className="h-9 px-4 rounded-xl bg-[#00875A] hover:bg-[#00704A] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Download Excel</span>
          </button>
        </div>
      </div>
    </div>
  )
}
