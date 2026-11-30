import React, { useEffect, useState } from 'react'
import {
  X,
  Copy,
  Check,
  Building2,
  MapPin,
  User,
  Calendar,
  Radio,
  ArrowUpRight,
  ArrowDownLeft,
  Clock,
  Tag,
  Laptop,
  Monitor,
  HardDrive,
  Loader2,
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

  const CopyField: React.FC<{ label: string; value?: string; copyId: string; accentClass?: string }> = ({
    label,
    value,
    copyId,
    accentClass = 'text-[#171717] dark:text-[#EDEDED]'
  }) => (
    <div className="flex items-center justify-between p-2 rounded-xl bg-white dark:bg-[#1C1C1C] border border-[#EAE7DF]/80 dark:border-[#303030]">
      <div className="min-w-0 pr-2">
        <p className="text-[9.5px] uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] font-bold">
          {label}
        </p>
        <p className={`font-mono font-bold text-xs truncate ${accentClass}`} title={value || '-'}>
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
        className="w-full max-w-3xl rounded-2xl bg-white dark:bg-[#1E1E1E] border border-[#EAE7DF] dark:border-[#2C2C2C] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150 flex flex-col max-h-[92dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-[#EAE7DF]/70 dark:border-[#2C2C2C] flex items-start justify-between gap-3 bg-[#FAF9F6] dark:bg-[#232323] shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#1A1A1A] border border-[#EAE7DF] dark:border-[#333333] flex items-center justify-center shrink-0">
              {getDeviceIcon(asset?.assetType, asset?.makeModel)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-bold text-[#171717] dark:text-[#EDEDED] truncate">
                  {isLoading ? 'Loading Asset Details...' : asset?.makeModel || 'Asset Details'}
                </h3>
                {asset?.assetId && (
                  <span className="px-2 py-0.5 rounded-md bg-white dark:bg-[#1C1C1C] border border-[#EAE7DF] dark:border-[#333] text-[10px] font-mono font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    ID #{asset.assetId}
                  </span>
                )}
              </div>
              {asset && (
                <div className="flex items-center gap-1.5 flex-wrap mt-1">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-md font-bold text-[10.5px] ${getAssetStateBadge(asset.assetState)}`}>
                    {asset.assetState || '-'}
                  </span>
                  {asset.substate && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md font-semibold text-[10.5px] bg-[#FEF3C7] dark:bg-[#78350F]/40 text-[#B45309] dark:text-[#FCD34D] border border-[#FDE68A] dark:border-[#92400E]">
                      {asset.substate}
                    </span>
                  )}
                  {asset.move && (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-bold ${
                        asset.move === 'OUT'
                          ? 'bg-[#DC2626] text-white'
                          : 'bg-[#059669] text-white'
                      }`}
                    >
                      {asset.move === 'OUT' ? (
                        <ArrowUpRight className="w-3 h-3 stroke-[2.5]" />
                      ) : (
                        <ArrowDownLeft className="w-3 h-3 stroke-[2.5]" />
                      )}
                      <span>{asset.move}</span>
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-[#99958D] hover:text-[#171717] dark:hover:text-white hover:bg-[#EDEAE2] dark:hover:bg-[#2C2C2C] transition-colors cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 text-xs">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-[#64748B] dark:text-[#94A3B8]">
              <Loader2 className="w-6 h-6 animate-spin text-[#1D63ED]" />
              <span className="font-medium">Fetching asset details...</span>
            </div>
          ) : error ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-[#DC2626] dark:text-[#F87171] text-center">
              <AlertCircle className="w-6 h-6" />
              <p className="font-semibold">{error}</p>
            </div>
          ) : asset ? (
            <>
              {asset.assetDescription && (
                <div className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#242424] border border-[#EAE7DF]/80 dark:border-[#2F2F2F]">
                  <p className="text-[9.5px] uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8] font-bold mb-0.5">
                    Asset Description
                  </p>
                  <p className="font-semibold text-[#171717] dark:text-[#EDEDED] text-xs">
                    {asset.assetDescription}
                  </p>
                  {(asset.assetType || asset.subAssetType) && (
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-1">
                      Type: <strong className="text-[#171717] dark:text-[#D1D5DB]">{asset.assetType || '-'}</strong>
                      {asset.subAssetType && asset.subAssetType !== asset.assetType && (
                        <> • Sub-type: <strong className="text-[#171717] dark:text-[#D1D5DB]">{asset.subAssetType}</strong></>
                      )}
                    </p>
                  )}
                </div>
              )}

              {/* Identifiers */}
              <div className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#242424] border border-[#EAE7DF]/80 dark:border-[#2F2F2F] space-y-2">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                  <Radio className="w-3.5 h-3.5 text-[#00a8e7]" />
                  <span>Identifiers &amp; Service Request</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <CopyField label="Asset Tag" value={asset.assetTag} copyId="tag" />
                  <CopyField label="Serial Number" value={asset.serialNumber} copyId="serial" />
                  <CopyField
                    label="RFID EPC"
                    value={asset.rfidEpc}
                    copyId="epc"
                    accentClass="text-[#00a8e7] dark:text-[#38bdf8]"
                  />
                  <CopyField label="Service Request (RITM)" value={asset.serviceRequest} copyId="ritm" />
                  {asset.sapAssetNo && (
                    <CopyField label="SAP Asset No" value={asset.sapAssetNo} copyId="sap" />
                  )}
                  {asset.assetTagRevised && asset.assetTagRevised !== asset.assetTag && (
                    <CopyField label="Revised Asset Tag" value={asset.assetTagRevised} copyId="revTag" />
                  )}
                </div>
              </div>

              {/* Place / Location */}
              <div className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#242424] border border-[#EAE7DF]/80 dark:border-[#2F2F2F] space-y-2">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                  <MapPin className="w-3.5 h-3.5 text-[#1D63ED]" />
                  <span>Location &amp; Stockroom</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2">
                    <p className="text-[9.5px] uppercase text-[#64748B] dark:text-[#94A3B8] font-bold">Stockroom</p>
                    <p className="font-semibold text-[#171717] dark:text-[#EDEDED] break-words">
                      <Building2 className="w-3.5 h-3.5 inline mr-1 text-[#00a8e7]" />
                      {asset.stockroomName || '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[9.5px] uppercase text-[#64748B] dark:text-[#94A3B8] font-bold">Stockroom Type</p>
                    <p className="font-semibold text-[#171717] dark:text-[#EDEDED]">{asset.stockroomType || '-'}</p>
                  </div>
                  <div>
                    <p className="text-[9.5px] uppercase text-[#64748B] dark:text-[#94A3B8] font-bold">Region</p>
                    <p className="font-semibold text-[#171717] dark:text-[#EDEDED]">{asset.assetRegion || '-'}</p>
                  </div>
                  <div>
                    <p className="text-[9.5px] uppercase text-[#64748B] dark:text-[#94A3B8] font-bold">Asset Location</p>
                    <p className="font-semibold text-[#171717] dark:text-[#EDEDED]">{asset.assetLocation || '-'}</p>
                  </div>
                  <div>
                    <p className="text-[9.5px] uppercase text-[#64748B] dark:text-[#94A3B8] font-bold">Sub-Location</p>
                    <p className="font-semibold text-[#171717] dark:text-[#EDEDED]">{asset.assetSubLocation || '-'}</p>
                  </div>
                  <div>
                    <p className="text-[9.5px] uppercase text-[#64748B] dark:text-[#94A3B8] font-bold">Plant</p>
                    <p className="font-mono font-semibold text-[#171717] dark:text-[#EDEDED]">{asset.plant || '-'}</p>
                  </div>
                  <div>
                    <p className="text-[9.5px] uppercase text-[#64748B] dark:text-[#94A3B8] font-bold">Storage Location</p>
                    <p className="font-mono font-semibold text-[#171717] dark:text-[#EDEDED]">{asset.storageLocation || '-'}</p>
                  </div>
                </div>
              </div>

              {/* Agent / Owner & Lifecycle */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#242424] border border-[#EAE7DF]/80 dark:border-[#2F2F2F] space-y-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                    <User className="w-3.5 h-3.5 text-[#7C3AED]" />
                    <span>Ownership &amp; Reservation</span>
                  </div>
                  <div className="space-y-1.5">
                    <div>
                      <p className="text-[9.5px] uppercase text-[#64748B] dark:text-[#94A3B8] font-bold">Assigned To</p>
                      <p className="font-semibold text-[#171717] dark:text-[#EDEDED]">
                        {asset.assignedTo || '-'}
                        {asset.assignedEmployeeNumber ? ` (${asset.assignedEmployeeNumber})` : ''}
                      </p>
                    </div>
                    <div>
                      <p className="text-[9.5px] uppercase text-[#64748B] dark:text-[#94A3B8] font-bold">Reserved For</p>
                      <p className="font-semibold text-[#171717] dark:text-[#EDEDED]">
                        {asset.reservedFor || '-'}
                        {asset.reservedEmployeeNumber ? ` (${asset.reservedEmployeeNumber})` : ''}
                      </p>
                    </div>
                    <div>
                      <p className="text-[9.5px] uppercase text-[#64748B] dark:text-[#94A3B8] font-bold">Tagged By / Status</p>
                      <p className="font-semibold text-[#171717] dark:text-[#EDEDED]">
                        {asset.taggedBy || '-'} {asset.taggingStatus ? `• ${asset.taggingStatus}` : ''}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#242424] border border-[#EAE7DF]/80 dark:border-[#2F2F2F] space-y-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                    <Calendar className="w-3.5 h-3.5 text-[#F5A23A]" />
                    <span>Lifecycle &amp; Gate Movement</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="text-[9.5px] uppercase text-[#64748B] dark:text-[#94A3B8] font-bold">Cap. Date</p>
                      <p className="font-mono font-semibold text-[#171717] dark:text-[#EDEDED]">{asset.assetCapitalizationDate || '-'}</p>
                    </div>
                    <div>
                      <p className="text-[9.5px] uppercase text-[#64748B] dark:text-[#94A3B8] font-bold">EOL Date</p>
                      <p className="font-mono font-semibold text-[#171717] dark:text-[#EDEDED]">{asset.eolDate || '-'}</p>
                    </div>
                    <div>
                      <p className="text-[9.5px] uppercase text-[#64748B] dark:text-[#94A3B8] font-bold">Tagging Time</p>
                      <p className="font-mono font-semibold text-[#171717] dark:text-[#EDEDED]">{asset.taggingDateTime || '-'}</p>
                    </div>
                    <div>
                      <p className="text-[9.5px] uppercase text-[#64748B] dark:text-[#94A3B8] font-bold">Last Gate Scan</p>
                      <p className="font-mono font-semibold text-[#171717] dark:text-[#EDEDED]">
                        <Clock className="w-3 h-3 inline mr-1 text-[#F5A23A]" />
                        {formatDt(asset.movementDateTime)}
                      </p>
                    </div>
                    {(asset.outDateTime || asset.inDateTime) && (
                      <>
                        <div>
                          <p className="text-[9.5px] uppercase text-[#64748B] dark:text-[#94A3B8] font-bold">Last OUT</p>
                          <p className="font-mono text-[#DC2626] dark:text-[#F87171] font-semibold">{formatDt(asset.outDateTime)}</p>
                        </div>
                        <div>
                          <p className="text-[9.5px] uppercase text-[#64748B] dark:text-[#94A3B8] font-bold">Last IN</p>
                          <p className="font-mono text-[#059669] dark:text-[#34D399] font-semibold">{formatDt(asset.inDateTime)}</p>
                        </div>
                      </>
                    )}
                    {asset.readerMac && (
                      <div className="col-span-2">
                        <p className="text-[9.5px] uppercase text-[#64748B] dark:text-[#94A3B8] font-bold">Reader MAC / Antenna</p>
                        <p className="font-mono font-semibold text-[#171717] dark:text-[#EDEDED]">
                          {asset.readerMac} {asset.readerAntenna ? `(Ant ${asset.readerAntenna})` : ''}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}
