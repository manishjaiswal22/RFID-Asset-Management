import React, { useState, useEffect, useRef, useMemo } from 'react'
import ReactCalendar from 'react-calendar'
import 'react-calendar/dist/Calendar.css'
import {
  X,
  FileSpreadsheet,
  Calendar,
  Search,
  ChevronDown,
  Check,
  RotateCcw,
  Clock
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
  enableTimeFilter: boolean
  setEnableTimeFilter: (val: boolean) => void
  exportFromTime: string
  setExportFromTime: (val: string) => void
  exportToTime: string
  setExportToTime: (val: string) => void
  exportStateFilter: string
  setExportStateFilter: (val: string) => void
  exportSubstateFilter: string
  setExportSubstateFilter: (val: string) => void
  stateOptions: string[]
  substateOptions: string[]
  availableExportColumns: string[]
  selectedExportColumns: string[]
  onToggleExportColumn: (col: string) => void
  activeFilterCount: number
  onResetFilters: () => void
}

interface DatePickerSelectProps {
  label: string
  value: string // YYYY-MM-DD or ''
  onChange: (val: string) => void
  placeholder?: string
}

const formatDateDisplay = (val: string) => {
  if (!val) return ''
  const [y, m, d] = val.slice(0, 10).split('-')
  if (!y || !m || !d) return val
  const dt = new Date(Number(y), Number(m) - 1, Number(d))
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  })
}

const DatePickerSelect: React.FC<DatePickerSelectProps> = ({
  label,
  value,
  onChange,
  placeholder = 'Select date'
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const [openUpward, setOpenUpward] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const handleToggle = () => {
    if (!isOpen && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect()
      setOpenUpward(window.innerHeight - rect.bottom < 300 && rect.top > 300)
    }
    setIsOpen((prev) => !prev)
  }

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

  const display = useMemo(() => formatDateDisplay(value), [value])
  const parsedDate = useMemo(
    () => (value ? new Date(`${value.slice(0, 10)}T00:00:00`) : null),
    [value]
  )

  return (
    <div ref={containerRef} className="relative">
      <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] mb-1">
        {label}
      </label>
      <button
        type="button"
        onClick={handleToggle}
        className={`w-full h-9 px-3 bg-white dark:bg-[#181818] border rounded-xl flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
          isOpen
            ? 'border-[#1D63ED] ring-2 ring-[#1D63ED]/15'
            : 'border-[#EAE7DF] dark:border-[#333333] hover:border-[#CBD5E1] dark:hover:border-[#444444]'
        }`}
      >
        <span className="flex items-center gap-2 truncate">
          <Calendar className="w-3.5 h-3.5 text-[#1D63ED] dark:text-[#60A5FA] shrink-0" />
          <span
            className={
              display
                ? 'font-medium text-[#171717] dark:text-[#EDEDED] tabular-nums'
                : 'font-normal text-[#99958D]'
            }
          >
            {display || placeholder}
          </span>
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {value && (
            <span
              onClick={(e) => {
                e.stopPropagation()
                onChange('')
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
        <div
          className={`react-dtp-wrapper absolute left-0 sm:w-72 bg-white dark:bg-[#1E1E1E] border border-[#EAE7DF] dark:border-[#333333] rounded-2xl shadow-xl z-50 p-2 overflow-hidden ${
            openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          <ReactCalendar
            value={parsedDate}
            onChange={(val) => {
              const dt = Array.isArray(val) ? val[0] : val
              if (!dt) {
                onChange('')
                setIsOpen(false)
                return
              }
              const pad = (n: number) => String(n).padStart(2, '0')
              onChange(`${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`)
              setIsOpen(false)
            }}
          />
        </div>
      )}
    </div>
  )
}

interface TimePickerSelectProps {
  label: string
  value: string // 24h "HH:mm"
  onChange: (val: string) => void
}

const HOURS_12 = ['12', '01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11']
const MINUTES_60 = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'))

const format24To12Display = (val: string) => {
  const [hStr, mStr] = (val || '09:00').split(':')
  const h24 = parseInt(hStr || '9', 10)
  const m = (mStr || '00').padStart(2, '0')
  const period = h24 >= 12 ? 'PM' : 'AM'
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  return {
    hour12: String(h12).padStart(2, '0'),
    minute: m,
    period: period as 'AM' | 'PM',
    display: `${String(h12).padStart(2, '0')}:${m} ${period}`
  }
}

const to24HourString = (hour12: string, minute: string, period: 'AM' | 'PM') => {
  let h = parseInt(hour12, 10) % 12
  if (period === 'PM') h += 12
  return `${String(h).padStart(2, '0')}:${minute}`
}

const TimePickerSelect: React.FC<TimePickerSelectProps> = ({ label, value, onChange }) => {
  const [isOpen, setIsOpen] = useState(false)
  const [openUpward, setOpenUpward] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const { hour12, minute, period, display } = useMemo(() => format24To12Display(value), [value])

  const handleToggle = () => {
    if (!isOpen && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect()
      setOpenUpward(window.innerHeight - rect.bottom < 230 && rect.top > 230)
    }
    setIsOpen((prev) => !prev)
  }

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

  return (
    <div ref={containerRef} className="relative">
      <label className="block text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] mb-1">
        {label}
      </label>
      <button
        type="button"
        onClick={handleToggle}
        className={`w-full h-9 px-3 bg-white dark:bg-[#1E1E1E] border rounded-xl flex items-center justify-between gap-2 text-xs font-semibold text-[#171717] dark:text-[#EDEDED] transition-colors cursor-pointer tabular-nums ${
          isOpen
            ? 'border-[#1D63ED] ring-2 ring-[#1D63ED]/15'
            : 'border-[#EAE7DF] dark:border-[#333333] hover:border-[#CBD5E1] dark:hover:border-[#444444]'
        }`}
      >
        <span className="flex items-center gap-2 truncate">
          <Clock className="w-3.5 h-3.5 text-[#1D63ED] dark:text-[#60A5FA] shrink-0" />
          <span>{display}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#94A3B8] shrink-0 transition-transform ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          className={`absolute left-0 right-0 sm:w-56 bg-white dark:bg-[#1E1E1E] border border-[#EAE7DF] dark:border-[#333333] rounded-2xl shadow-xl z-50 p-2.5 ${
            openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          <div className="grid grid-cols-3 gap-1.5">
            {/* Hours */}
            <div>
              <div className="text-[9.5px] font-bold uppercase tracking-wider text-center text-[#94A3B8] pb-1 mb-1 border-b border-[#EAE7DF]/60 dark:border-[#2C2C2C]">
                Hr
              </div>
              <div className="max-h-40 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden space-y-0.5">
                {HOURS_12.map((h) => {
                  const active = h === hour12
                  return (
                    <button
                      key={h}
                      type="button"
                      onClick={() => onChange(to24HourString(h, minute, period))}
                      className={`w-full py-1 rounded-lg text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1D63ED] text-white shadow-2xs'
                          : 'text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F1F5F9] dark:hover:bg-[#2A2A2A]'
                      }`}
                    >
                      {h}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Minutes */}
            <div>
              <div className="text-[9.5px] font-bold uppercase tracking-wider text-center text-[#94A3B8] pb-1 mb-1 border-b border-[#EAE7DF]/60 dark:border-[#2C2C2C]">
                Min
              </div>
              <div className="max-h-40 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden space-y-0.5">
                {MINUTES_60.map((m) => {
                  const active = m === minute
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onChange(to24HourString(hour12, m, period))}
                      className={`w-full py-1 rounded-lg text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1D63ED] text-white shadow-2xs'
                          : 'text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F1F5F9] dark:hover:bg-[#2A2A2A]'
                      }`}
                    >
                      {m}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* AM / PM */}
            <div>
              <div className="text-[9.5px] font-bold uppercase tracking-wider text-center text-[#94A3B8] pb-1 mb-1 border-b border-[#EAE7DF]/60 dark:border-[#2C2C2C]">
                Period
              </div>
              <div className="space-y-1">
                {(['AM', 'PM'] as const).map((p) => {
                  const active = p === period
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => onChange(to24HourString(hour12, minute, p))}
                      className={`w-full py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1D63ED] text-white shadow-2xs'
                          : 'text-[#475569] dark:text-[#CBD5E1] bg-[#FAF9F6] dark:bg-[#181818] hover:bg-[#F1F5F9] dark:hover:bg-[#2A2A2A]'
                      }`}
                    >
                      {p}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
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
  const [openUpward, setOpenUpward] = useState(false)
  const [query, setQuery] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)

  const handleToggle = () => {
    if (!isOpen && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect()
      setOpenUpward(window.innerHeight - rect.bottom < 250 && rect.top > 250)
    }
    setIsOpen((prev) => !prev)
  }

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
        onClick={handleToggle}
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
        <div
          className={`absolute left-0 right-0 bg-white dark:bg-[#1C1C1C] border border-[#EAE7DF] dark:border-[#333333] rounded-xl shadow-xl z-50 overflow-hidden ${
            openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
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
  enableTimeFilter,
  setEnableTimeFilter,
  exportFromTime,
  setExportFromTime,
  exportToTime,
  setExportToTime,
  exportStateFilter,
  setExportStateFilter,
  exportSubstateFilter,
  setExportSubstateFilter,
  stateOptions,
  substateOptions,
  availableExportColumns,
  selectedExportColumns,
  onToggleExportColumn,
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

          {/* Date-Only Pickers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DatePickerSelect
              label="From Date"
              value={exportFromDate}
              onChange={setExportFromDate}
            />
            <DatePickerSelect
              label="To Date"
              value={exportToDate}
              onChange={setExportToDate}
            />
          </div>

          {/* Optional Specific Time Window Checkbox & Inputs */}
          <div
            className={`rounded-xl border transition-colors ${
              enableTimeFilter
                ? 'border-[#BAE6FD] dark:border-[#0284C7]/50 bg-[#F0F9FF]/70 dark:bg-[#0284C7]/10'
                : 'border-[#EAE7DF] dark:border-[#333333] bg-[#FAF9F6] dark:bg-[#181818]'
            }`}
          >
            <label className="flex items-center justify-between gap-3 px-3 py-2.5 cursor-pointer select-none">
              <div className="flex items-center gap-2.5 min-w-0">
                <input
                  type="checkbox"
                  checked={enableTimeFilter}
                  onChange={(e) => setEnableTimeFilter(e.target.checked)}
                  className="sr-only"
                />
                <span
                  className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                    enableTimeFilter
                      ? 'bg-[#1D63ED] border-[#1D63ED] text-white'
                      : 'bg-white dark:bg-[#232323] border-[#CBD5E1] dark:border-[#444444]'
                  }`}
                >
                  {enableTimeFilter && <Check className="w-3 h-3 stroke-[3]" />}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#171717] dark:text-[#EDEDED] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#1D63ED] dark:text-[#60A5FA] shrink-0" />
                    <span>Filter by specific time range</span>
                  </div>
                  <p className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8] truncate">
                    Include only transactions between From &amp; To hours
                  </p>
                </div>
              </div>
            </label>

            {enableTimeFilter && (
              <div className="px-3 pb-3 pt-2 border-t border-[#BAE6FD]/60 dark:border-[#0284C7]/25 grid grid-cols-2 gap-3">
                <TimePickerSelect
                  label="From Time"
                  value={exportFromTime}
                  onChange={setExportFromTime}
                />
                <TimePickerSelect
                  label="To Time"
                  value={exportToTime}
                  onChange={setExportToTime}
                />
              </div>
            )}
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

          {/* Selected / Visible Columns for Export */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                Export Fields ({selectedExportColumns.length}/{availableExportColumns.length})
              </label>
              <span className="text-[10px] text-[#94A3B8]">Synced with table view</span>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden p-2 rounded-xl border border-[#EAE7DF] dark:border-[#333333] bg-[#FAF9F6] dark:bg-[#181818]">
              {availableExportColumns.map((col) => {
                const active = selectedExportColumns.includes(col)
                return (
                  <button
                    key={col}
                    type="button"
                    onClick={() => onToggleExportColumn(col)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#E0F2FE] dark:bg-[#0284C7]/25 text-[#0369A1] dark:text-[#38BDF8] border-[#BAE6FD] dark:border-[#0284C7]/50'
                        : 'bg-white dark:bg-[#232323] text-[#64748B] dark:text-[#94A3B8] border-[#EAE7DF] dark:border-[#333333] hover:text-[#171717] dark:hover:text-white'
                    }`}
                  >
                    {active && <Check className="w-3 h-3 stroke-[2.5]" />}
                    <span>{col}</span>
                  </button>
                )
              })}
            </div>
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
