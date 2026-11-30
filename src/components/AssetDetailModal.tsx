import React, { useEffect, useState } from 'react'
import {
  X,
  Copy,
  Check,
  Building2,
  Radio,
  ArrowUpRight,
  ArrowDownLeft,
  Clock,
  Tag,
  Laptop,
  Monitor,
  HardDrive,
  FileText,
  AlertCircle
} from 'lucide-react'
import type { AssetDetail } from '../types/stockroomDashboard'

interface AssetDetailModalProps {
  isOpen: boolean
  isLoading: boolean
  error: string | null
  asset: AssetDetail | null
  onClose: () => void
  getAssetStateBadge: (state?: string) => string
}

const formatDt = (dt?: string | null) => {
  if (!dt) return '-'
  return dt.replace('T', ' ').slice(0, 19)
}

const getDeviceIcon = (type?: string, model: string = '') => {
  const lower = ((type || '') + ' ' + model).toLowerCase()
  if (lower.includes('wyse') || lower.includes('client')) {
    return <HardDrive className="w-5 h-5 text-[#1D63ED] dark:text-[#60A5FA]" />
  }
  if (lower.includes('laptop') || lower.includes('chromebook')) {
    return <Laptop className="w-5 h-5 text-[#1D63ED] dark:text-[#60A5FA]" />
  }
  if (lower.includes('desktop') || lower.includes('pc') || lower.includes('box')) {
    return <Monitor className="w-5 h-5 text-[#1D63ED] dark:text-[#60A5FA]" />
  }
  return <Tag className="w-5 h-5 text-[#1D63ED] dark:text-[#60A5FA]" />
}

const ShimmerBlock: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`animate-pulse rounded-md bg-[#E5E2DA] dark:bg-[#2E2E2E] ${className}`} />
)

export const AssetDetailModal: React.FC<AssetDetailModalProps> = ({
  isOpen,
  isLoading,
  error,
  asset,
  onClose,
  getAssetStateBadge
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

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

  const handleCopy = (val: string, key: string) => {
    if (!val) return
    navigator.clipboard.writeText(val)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600)
  }

  const CopyField: React.FC<{
    label: string
    value?: string
    copyId: string
    accentClass?: string
    icon?: React.ReactNode
  }> = ({
    label,
    value,
    copyId,
    accentClass = 'text-[#171717] dark:text-[#EDEDED]',
    icon
  }) => (
    <div className="flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-[#1C1C1C] border border-[#EAE7DF]/80 dark:border-[#303030]">
      <div className="min-w-0 pr-2">
        <p className="text-[9.5px] uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] font-bold flex items-center gap-1">
          {icon}
          <span>{label}</span>
        </p>
        <p className={`font-mono font-bold text-xs truncate mt-0.5 ${accentClass}`} title={value || '-'}>
          {value || '-'}
        </p>
      </div>
      {value && (
        <button
          type="button"
          onClick={() => handleCopy(value, copyId)}
          className="p-1.5 text-[#94A3B8] hover:text-[#1D63ED] rounded-lg transition-colors cursor-pointer shrink-0"
          aria-label={`Copy ${label}`}
        >
          {copiedKey === copyId ? (
            <Check className="w-3.5 h-3.5 text-[#10B981]" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
        </button>
      )}
    </div>
  )

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-2.5 sm:p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#EAE7DF] dark:border-[#2C2C2C] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-[#EAE7DF]/70 dark:border-[#2C2C2C] flex items-center justify-between gap-3 bg-[#FAF9F6] dark:bg-[#232323] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#1A1A1A] border border-[#EAE7DF] dark:border-[#333333] flex items-center justify-center shrink-0">
              {isLoading ? (
                <ShimmerBlock className="w-5 h-5" />
              ) : (
                getDeviceIcon(asset?.assetType, asset?.makeModel)
              )}
            </div>
            <div className="min-w-0">
              {isLoading ? (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <ShimmerBlock className="h-4 w-40" />
                    <ShimmerBlock className="h-4 w-16" />
                  </div>
                  <ShimmerBlock className="h-3 w-20" />
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm sm:text-base font-bold text-[#171717] dark:text-[#EDEDED] truncate">
                      {asset?.makeModel || 'Asset Details'}
                    </h3>
                    {asset?.assetId && (
                      <span className="px-2 py-0.5 rounded-md bg-white dark:bg-[#1C1C1C] border border-[#EAE7DF] dark:border-[#333] text-[10px] font-mono font-semibold text-[#1D63ED] dark:text-[#60A5FA]">
                        ID #{asset.assetId}
                      </span>
                    )}
                  </div>
                  {asset?.assetType && (
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] font-medium mt-0.5">
                      {asset.assetType}
                    </p>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isLoading && asset?.move && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold tracking-wider ${
                  asset.move === 'OUT'
                    ? 'bg-[#DC2626] text-white'
                    : 'bg-[#059669] text-white'
                }`}
              >
                {asset.move === 'OUT' ? (
                  <ArrowUpRight className="w-3.5 h-3.5 stroke-[2.5]" />
                ) : (
                  <ArrowDownLeft className="w-3.5 h-3.5 stroke-[2.5]" />
                )}
                <span>{asset.move}</span>
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-[#99958D] hover:text-[#171717] dark:hover:text-white hover:bg-[#EDEAE2] dark:hover:bg-[#2C2C2C] transition-colors cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 text-xs">
          {isLoading ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Left Shimmer Card */}
              <div className="p-3.5 rounded-xl bg-[#FAF9F6] dark:bg-[#242424] border border-[#EAE7DF]/80 dark:border-[#2F2F2F] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="p-2.5 rounded-xl bg-white dark:bg-[#1C1C1C] border border-[#EAE7DF]/80 dark:border-[#303030] space-y-2"
                  >
                    <ShimmerBlock className="h-2.5 w-20" />
                    <ShimmerBlock className="h-4 w-full" />
                  </div>
                ))}
              </div>
              {/* Right Shimmer Card */}
              <div className="p-3.5 rounded-xl bg-[#FAF9F6] dark:bg-[#242424] border border-[#EAE7DF]/80 dark:border-[#2F2F2F] space-y-3">
                <div className="space-y-1.5">
                  <ShimmerBlock className="h-2.5 w-20" />
                  <ShimmerBlock className="h-4 w-64" />
                </div>
                <div className="grid grid-cols-2 gap-3 pt-1">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="space-y-1.5">
                      <ShimmerBlock className="h-2.5 w-24" />
                      <ShimmerBlock className="h-5 w-28" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : error ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-[#DC2626] dark:text-[#F87171] text-center">
              <AlertCircle className="w-6 h-6" />
              <p className="font-semibold">{error}</p>
            </div>
          ) : asset ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Left Card: Identifiers & Description */}
              <div className="p-3.5 rounded-xl bg-[#FAF9F6] dark:bg-[#242424] border border-[#EAE7DF]/80 dark:border-[#2F2F2F] grid grid-cols-1 sm:grid-cols-2 gap-2.5 content-start">
                <CopyField label="Asset Tag" value={asset.assetTag} copyId="tag" />
                <CopyField label="Serial Number" value={asset.serialNumber} copyId="serial" />
                <CopyField
                  label="RFID EPC"
                  value={asset.rfidEpc}
                  copyId="epc"
                  accentClass="text-[#00a8e7] dark:text-[#38bdf8]"
                  icon={<Radio className="w-3 h-3 text-[#00a8e7]" />}
                />
                <CopyField
                  label="Asset Description"
                  value={asset.assetDescription}
                  copyId="desc"
                  accentClass="text-[#1D63ED] dark:text-[#60A5FA]"
                />
              </div>

              {/* Right Card: Stockroom, State, RITM & Movement */}
              <div className="p-3.5 rounded-xl bg-[#FAF9F6] dark:bg-[#242424] border border-[#EAE7DF]/80 dark:border-[#2F2F2F] space-y-3">
                <div>
                  <p className="text-[9.5px] uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] font-bold flex items-center gap-1 mb-0.5">
                    <Building2 className="w-3 h-3 text-[#00a8e7]" />
                    <span>Stockroom</span>
                  </p>
                  <p className="font-bold text-[#171717] dark:text-[#EDEDED] text-xs sm:text-sm break-words">
                    {asset.stockroomName || '-'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <p className="text-[9.5px] uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] font-bold mb-1">
                      Asset State &amp; Substate
                    </p>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md font-bold text-[10.5px] ${getAssetStateBadge(
                          asset.assetState
                        )}`}
                      >
                        {asset.assetState || '-'}
                      </span>
                      {asset.substate && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md font-semibold text-[10.5px] bg-white dark:bg-[#1C1C1C] text-[#475569] dark:text-[#CBD5E1] border border-[#EAE7DF] dark:border-[#333333]">
                          {asset.substate}
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <p className="text-[9.5px] uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] font-bold mb-1">
                      Service Request (RITM)
                    </p>
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-mono font-bold text-xs text-[#171717] dark:text-[#EDEDED] flex items-center gap-1 truncate">
                        <FileText className="w-3.5 h-3.5 text-[#00a8e7] shrink-0" />
                        <span className="truncate">{asset.serviceRequest || '-'}</span>
                      </span>
                      {asset.serviceRequest && (
                        <button
                          type="button"
                          onClick={() => handleCopy(asset.serviceRequest || '', 'ritm')}
                          className="p-1 text-[#94A3B8] hover:text-[#1D63ED] rounded-md transition-colors cursor-pointer shrink-0"
                          aria-label="Copy Service Request"
                        >
                          {copiedKey === 'ritm' ? (
                            <Check className="w-3.5 h-3.5 text-[#10B981]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <p className="text-[9.5px] uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] font-bold mb-1">
                      Movement
                    </p>
                    {asset.move ? (
                      <span
                        className={`inline-flex items-center gap-1 font-bold text-xs ${
                          asset.move === 'OUT'
                            ? 'text-[#DC2626] dark:text-[#F87171]'
                            : 'text-[#059669] dark:text-[#34D399]'
                        }`}
                      >
                        {asset.move === 'OUT' ? (
                          <ArrowUpRight className="w-3.5 h-3.5 stroke-[2.5]" />
                        ) : (
                          <ArrowDownLeft className="w-3.5 h-3.5 stroke-[2.5]" />
                        )}
                        <span>{asset.move}</span>
                      </span>
                    ) : (
                      <span className="text-[#64748B]">-</span>
                    )}
                  </div>

                  <div>
                    <p className="text-[9.5px] uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] font-bold mb-1">
                      Movement Date-Time
                    </p>
                    <p className="font-mono font-bold text-xs text-[#171717] dark:text-[#EDEDED] flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[#F5A23A] shrink-0" />
                      <span>{formatDt(asset.movementDateTime)}</span>
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
