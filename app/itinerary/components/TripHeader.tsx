"use client"

import {
  MapPin, Calendar, Users, List, CalendarDays, Map, FileText,
  Loader2, MoveLeft, BedDouble
} from "lucide-react"
import { Trip } from "../types/types"
import { useState, useRef, useEffect } from "react"
import { useRouter } from "next/navigation"
import LocationSearch from "./LocationSearch"
import { createClient } from "@/lib/supabase/client"
import DocumentsPanel from "./DocumentsPanel"
import TripList from "./TripCard"
import dynamic from "next/dynamic"
import CalendarGrid from "./CalendarGrid"
import Link from "next/link"
const CaliforniaMap = dynamic(() => import("@/app/map/map_view"), { ssr: false })

interface Props {
  trip: Trip
}

export function BackButton({ message, route }: { message: string; route: string }) {
  return (
    <Link href={route}>
      <div className="bg-gray-900/30 hover:bg-gray-600/30 hover:cursor-pointer text-white flex px-2 py-1 rounded-md items-align">
        <MoveLeft size={20} /><span className="ps-0.5">{message}</span>
      </div>
    </Link>
  )
}

// ─── Custom date range picker ─────────────────────────────────────────────────

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"]
const DAYS_OF_WEEK = ["Su","Mo","Tu","We","Th","Fr","Sa"]

function toKey(d: Date) { return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` }
function fmtDisplay(d: Date) {
  return `${(d.getMonth()+1).toString().padStart(2,"0")}/${d.getDate().toString().padStart(2,"0")}/${d.getFullYear()}`
}
function dateToISO(d: Date) { return d.toISOString().split("T")[0] }
function parseISO(s: string): Date | null {
  if (!s) return null
  const [y, m, d] = s.split("-").map(Number)
  const date = new Date(y, m - 1, d)
  date.setHours(0,0,0,0)
  return date
}

interface CalPopupProps {
  viewDate: Date
  startDate: Date | null
  endDate: Date | null
  which: "start" | "end"
  onShift: (dir: number) => void
  onPick: (date: Date) => void
}

function CalPopup({ viewDate, startDate, endDate, which, onShift, onPick }: CalPopupProps) {
  const today = new Date(); today.setHours(0,0,0,0)
  const first = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1)
  const last  = new Date(viewDate.getFullYear(), viewDate.getMonth()+1, 0)

  const cells = []
  for (let i = 0; i < first.getDay(); i++) cells.push(<div key={`e-${i}`} />)
  for (let d = 1; d <= last.getDate(); d++) {
    const date = new Date(viewDate.getFullYear(), viewDate.getMonth(), d)
    date.setHours(0,0,0,0)
    const isStart  = startDate && toKey(date) === toKey(startDate)
    const isEnd    = endDate   && toKey(date) === toKey(endDate)
    const inRange  = startDate && endDate && date > startDate && date < endDate
    const isToday  = toKey(date) === toKey(today)
    const disabled = which === "end" ? (startDate ? date < startDate : false) : false

    let cls = "w-8 h-8 flex items-center justify-center text-[13px] relative cursor-pointer select-none "
    if (disabled)              cls += "text-gray-300 cursor-default "
    else if (isStart && isEnd) cls += "bg-[#F5C300] text-[#3d3000] font-medium rounded-lg "
    else if (isStart)          cls += "bg-[#F5C300] text-[#3d3000] font-medium rounded-l-lg "
    else if (isEnd)            cls += "bg-[#FF8C00] text-white font-medium rounded-r-lg "
    else if (inRange)          cls += "bg-yellow-50 text-[#92600a] rounded-none "
    else                       cls += "hover:bg-yellow-50 hover:text-[#92600a] rounded-lg "

    cells.push(
      <div key={d} className={cls} onClick={() => !disabled && onPick(date)}>
        {d}
        {isToday && !isStart && !isEnd && (
          <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[#F5C300]" />
        )}
      </div>
    )
  }

  return (
    <div className="absolute top-full left-0 mt-1.5 bg-white border border-gray-200 rounded-2xl p-4 z-50 shadow-lg w-[272px]">
      <div className="flex items-center justify-between mb-3">
        <button onClick={() => onShift(-1)} className="w-7 h-7 rounded-lg border border-gray-100 hover:bg-gray-50 flex items-center justify-center text-gray-500 text-base transition-colors cursor-pointer">‹</button>
        <span className="text-[14px] font-medium text-gray-900">{MONTHS[viewDate.getMonth()]} {viewDate.getFullYear()}</span>
        <button onClick={() => onShift(1)}  className="w-7 h-7 rounded-lg border border-gray-100 hover:bg-gray-50 flex items-center justify-center text-gray-500 text-base transition-colors cursor-pointer">›</button>
      </div>
      <div className="grid grid-cols-7 mb-1">
        {DAYS_OF_WEEK.map(d => (
          <div key={d} className="w-8 h-6 flex items-center justify-center text-[11px] font-medium text-gray-400">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-0.5">{cells}</div>
    </div>
  )
}

interface TripDatePickerProps {
  startDate: Date | null
  endDate: Date | null
  onSave: (start: string, end: string) => void
}

function TripDatePicker({ startDate, endDate, onSave }: TripDatePickerProps) {
  const [openCal, setOpenCal]       = useState<"start" | "end" | null>(null)
  const [localStart, setLocalStart] = useState<Date | null>(startDate)
  const [localEnd,   setLocalEnd]   = useState<Date | null>(endDate)
  const [startView,  setStartView]  = useState(startDate ?? new Date())
  const [endView,    setEndView]    = useState(endDate ?? new Date())
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpenCal(null)
    }
    document.addEventListener("mousedown", handler)
    return () => document.removeEventListener("mousedown", handler)
  }, [])

  function pickStart(d: Date) {
    setLocalStart(d)
    if (localEnd && localEnd <= d) setLocalEnd(null)
    setOpenCal(null)
    if (localEnd && localEnd > d) onSave(dateToISO(d), dateToISO(localEnd))
  }

  function pickEnd(d: Date) {
    setLocalEnd(d)
    setOpenCal(null)
    if (localStart) onSave(dateToISO(localStart), dateToISO(d))
  }

  function openEnd() {
    if (localStart) setEndView(new Date(localStart.getFullYear(), localStart.getMonth(), 1))
    setOpenCal(prev => prev === "end" ? null : "end")
  }

  return (
    <div ref={containerRef} className="flex items-center gap-1 flex-wrap">
      <Calendar size={16} className="text-gray-400 flex-shrink-0" />
      <div className="relative">
        <button onClick={() => setOpenCal(prev => prev === "start" ? null : "start")} className="text-sm text-gray-600 hover:text-black cursor-pointer bg-transparent border-none outline-none">
          {localStart ? fmtDisplay(localStart) : "Add start date"}
        </button>
        {openCal === "start" && (
          <CalPopup viewDate={startView} startDate={localStart} endDate={localEnd} which="start"
            onShift={dir => setStartView(v => new Date(v.getFullYear(), v.getMonth()+dir, 1))}
            onPick={pickStart} />
        )}
      </div>
      {(localStart || localEnd) && <span className="text-gray-400 text-sm mx-0.5">–</span>}
      <div className="relative">
        <button onClick={openEnd} className="text-sm text-gray-600 hover:text-black cursor-pointer bg-transparent border-none outline-none">
          {localEnd ? fmtDisplay(localEnd) : "Add end date"}
        </button>
        {openCal === "end" && (
          <CalPopup viewDate={endView} startDate={localStart} endDate={localEnd} which="end"
            onShift={dir => setEndView(v => new Date(v.getFullYear(), v.getMonth()+dir, 1))}
            onPick={pickEnd} />
        )}
      </div>
    </div>
  )
}

// ─── Main TripHeader ──────────────────────────────────────────────────────────

export default function TripHeader({ trip }: Props) {
  const [list, setList]           = useState(true)
  const [map, setMap]             = useState(false)
  const [calendar, setCalendar]   = useState(false)
  const [documents, setDocuments] = useState(false)

  const router = useRouter()
  const [title, setTitle]     = useState(trip.title)
  const [editing, setEditing] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { if (editing) inputRef.current?.select() }, [editing])

  const [location, setLocation]               = useState(trip.location || "")
  const [editingLocation, setEditingLocation] = useState(false)
  const [stay, setStay]                       = useState(trip.stayLocation || "")
  const [editingStay, setEditingStay]         = useState(false)
  const [startDate, setStartDate]             = useState(trip.startDate || "")
  const [endDate, setEndDate]                 = useState(trip.endDate || "")
  const [dateError, setDateError]             = useState<string | null>(null)
  const [startForwardConflict, setStartForwardConflict] = useState<{ newStart: string; suggestedEnd: string } | null>(null)

  const saveLocation = async (location: string, coords?: { lat: number; lng: number }) => {
    const res = await fetch('/api/auth/itinerary', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: trip.id, location, lat: coords?.lat, lng: coords?.lng }),
    })
    if (!res.ok) console.log(await res.json())
  }

  const saveStay = async (stayLocation: string, coords?: { lat: number; lng: number }) => {
    const trimmed = stayLocation.trim()
    // Clicking away without picking anything new keeps the saved stay and its coords
    if (!coords && trimmed === (trip.stayLocation || "")) return
    const res = await fetch('/api/auth/itinerary', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: trip.id,
        stay_location: trimmed || null,
        stay_lat: coords?.lat ?? null,
        stay_lng: coords?.lng ?? null,
      }),
    })
    if (!res.ok) {
      console.log(await res.json())
      return
    }
    router.refresh()
  }

  const saveItinerary = async (fields: {
    title?: string; location?: string; start_date?: string; end_date?: string
    cover_photo_url?: string | null; confirm_date_shift?: boolean
  }) => {
    setDateError(null)
    const res = await fetch('/api/auth/itinerary', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: trip.id, ...fields }),
    })
    if (!res.ok) {
      const data = await res.json()
      if (data.code === 'START_FORWARD') {
        setStartForwardConflict({ newStart: fields.start_date!, suggestedEnd: data.suggested_end })
        setStartDate(trip.startDate || "")
        return
      }
      if (data.code === 'EVENTS_ON_CUT_DAYS') {
        setDateError("Can't shorten the trip — some days being removed still have events.")
        setEndDate(trip.endDate || "")
        return
      }
      return
    }
    if (fields.start_date !== undefined || fields.end_date !== undefined) {
      window.location.reload()
    } else {
      router.refresh()
    }
  }

  const handleConfirmStartForward = async () => {
    if (!startForwardConflict) return
    setStartForwardConflict(null)
    await saveItinerary({ start_date: startForwardConflict.newStart, end_date: startForwardConflict.suggestedEnd, confirm_date_shift: true })
  }

  const [coverImage, setCoverImage]   = useState<string | null>(trip.cover_photo_url || null)
  const [uploading, setUploading]     = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ""
    setUploading(true)
    setUploadError(null)
    try {
      const supabase = createClient()
      const filePath = `${trip.id}/cover`
      const { error: uploadErr } = await supabase.storage.from("itinerary-covers").upload(filePath, file, { upsert: true })
      if (uploadErr) throw uploadErr
      const { data: { publicUrl } } = supabase.storage.from("itinerary-covers").getPublicUrl(filePath)
      const bustUrl = `${publicUrl}?t=${Date.now()}`
      const res = await fetch('/api/auth/itinerary', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: trip.id, cover_photo_url: bustUrl }) })
      if (!res.ok) throw new Error('Failed to save cover photo')
      setCoverImage(bustUrl)
    } catch (err) {
      console.error("Upload failed:", err)
      setUploadError("Failed to upload photo. Please try again.")
    } finally {
      setUploading(false)
    }
  }

  return (
    <div>
      <div className="w-full mx-auto rounded-2xl shadow-lg bg-white">

        {/* HERO IMAGE */}
        <div className="relative w-full h-[200px] sm:h-[280px]">
          {coverImage ? (
            <>
              <img src={coverImage} alt="Trip cover" className="w-full h-full object-cover rounded-t-2xl" />
              <label className={`absolute bottom-3 right-3 cursor-pointer bg-white bg-opacity-80 text-gray-700 text-xs px-3 py-1.5 rounded-full shadow hover:bg-opacity-100 transition-all flex items-center gap-1.5 ${uploading ? "opacity-50 pointer-events-none" : ""}`}>
                {uploading ? <><Loader2 size={12} className="animate-spin" /> Uploading...</> : "Change photo"}
                <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} disabled={uploading} />
              </label>
            </>
          ) : (
            <label className={`w-full h-full flex flex-col items-center justify-center gap-2 text-gray-500 text-sm cursor-pointer hover:text-gray-700 transition-colors rounded-t-2xl ${uploading ? "opacity-50 pointer-events-none" : ""}`}>
              {uploading ? (
                <><Loader2 size={24} className="animate-spin text-gray-400" /><span>Uploading...</span></>
              ) : (
                <><div className="w-10 h-10 bg-gray-400 rounded-full flex items-center justify-center text-white text-xl">+</div><span>Upload cover photo</span></>
              )}
              <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} disabled={uploading} />
            </label>
          )}
          {uploadError && (
            <div className="absolute bottom-3 left-3 bg-red-100 text-red-600 text-xs px-3 py-1.5 rounded-full">{uploadError}</div>
          )}
        </div>

        {/* CONTENT */}
        <div className="p-4 sm:p-6">

          {/* Title row + action buttons */}
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3">

            {/* Left: title + meta */}
            <div className="min-w-0 flex-1">
              {editing ? (
                <input
                  ref={inputRef}
                  className="text-xl sm:text-2xl font-bold border border-yellow-400 rounded px-2 outline-none focus:ring-2 focus:ring-yellow-300 w-full"
                  value={title}
                  autoFocus
                  onChange={e => setTitle(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === "Enter") { e.currentTarget.blur(); setEditing(false) }
                    if (e.key === "Escape") setEditing(false)
                  }}
                  onBlur={() => { setEditing(false); saveItinerary({ title }) }}
                />
              ) : (
                <h1 className="text-2xl sm:text-3xl font-bold cursor-pointer truncate" onClick={() => setEditing(true)}>{title}</h1>
              )}

              {/* Trip meta info */}
              <div className="flex flex-wrap gap-3 sm:gap-6 mt-3 text-gray-500 text-sm">
                <div className="flex items-center gap-1">
                  <MapPin size={16} />
                  {editingLocation ? (
                    <LocationSearch value={location} onChange={val => setLocation(val)} onClose={(val, coords) => { setEditingLocation(false); saveLocation(val, coords) }} />
                  ) : (
                    <span className="cursor-pointer hover:text-black" onClick={() => setEditingLocation(true)}>
                      {location || "Add location"}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <BedDouble size={16} />
                  {editingStay ? (
                    <LocationSearch
                      value={stay}
                      onChange={val => setStay(val)}
                      onClose={(val, coords) => { setEditingStay(false); setStay(val); saveStay(val, coords) }}
                      placeholder="Hotel, Airbnb, or address"
                    />
                  ) : (
                    <span className="cursor-pointer hover:text-black" onClick={() => setEditingStay(true)}>
                      {stay || "Add stay"}
                    </span>
                  )}
                </div>
                <div className="flex flex-col gap-1">
                  <TripDatePicker
                    startDate={parseISO(startDate)}
                    endDate={parseISO(endDate)}
                    onSave={(start, end) => { setStartDate(start); setEndDate(end); saveItinerary({ start_date: start, end_date: end }) }}
                  />
                  {dateError && <p className="text-xs text-red-500 ml-5">{dateError}</p>}
                </div>
                <div className="flex items-center gap-1">
                  <Users size={16} />
                  {trip.travelers.length} traveler(s)
                </div>
              </div>

              {/* View icons */}
              <div className="flex gap-4 sm:gap-5 mt-4 text-gray-600">
                <button title="List View" onClick={() => { setList(true); setMap(false); setCalendar(false); setDocuments(false) }} className="cursor-pointer hover:text-black transition"><List size={20} /></button>
                <button title="Calendar View" onClick={() => { setCalendar(true); setList(false); setMap(false); setDocuments(false) }} className="cursor-pointer hover:text-black transition"><CalendarDays size={20} /></button>
                <button title="Map View" onClick={() => { setMap(true); setList(false); setCalendar(false); setDocuments(false) }} className="cursor-pointer hover:text-black transition"><Map size={20} /></button>
                <button title="Documents" onClick={() => { setDocuments(true); setList(false); setMap(false); setCalendar(false) }} className="cursor-pointer hover:text-black transition"><FileText size={20} /></button>
              </div>
            </div>
          </div>
        </div>

        {/* START FORWARD CONFIRMATION MODAL */}
        {startForwardConflict && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 px-4">
            <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-xl w-full max-w-sm p-6 flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <h2 className="text-lg font-bold text-gray-900">Adjust trip dates?</h2>
                <p className="text-sm text-gray-500">
                  Moving the start date forward will shift all events to maintain their relative position.
                  The end date will be adjusted to <span className="font-medium text-gray-700">{startForwardConflict.suggestedEnd}</span>.
                </p>
              </div>
              <div className="flex gap-3">
                <button onClick={() => { setStartForwardConflict(null); setStartDate(trip.startDate || "") }} className="flex-1 py-2.5 text-sm font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-xl transition-all cursor-pointer">Cancel</button>
                <button onClick={handleConfirmStartForward} className="flex-1 py-2.5 text-sm font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-500 rounded-xl transition-all cursor-pointer">Adjust end date</button>
              </div>
            </div>
          </div>
        )}

      </div>

      {list && <TripList trip={trip} />}
      {map && <CaliforniaMap days={trip.days} />}
      {documents && <DocumentsPanel tripId={trip.id} />}
      {calendar && (
        <CalendarGrid
          days={trip.days.filter(d => d.date).map(d => ({ id: d.id, date: d.date!, events: d.events }))}
          tripId={trip.id}
          members={trip.travelers}
        />
      )}
    </div>
  )
}