"use client"

import { useState } from "react"
import { ArrowLeft, ArrowRight, X } from "lucide-react"
import type { Widget } from "@/app/itinerary/types/types"
import type { Day } from "@/app/itinerary/day"

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]

function toDateKey(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

export default function BookmarkCalendarModal({
  widget,
  days,
  onClose,
  onConfirm,
}: {
  widget: Widget
  days: Day[]
  onClose: () => void
  onConfirm: (day: Day) => void
}) {
  // Map "YYYY-MM-DD" -> trip day (and its position, for "Day N" labels)
  const tripDayByDate = new Map<string, { day: Day; index: number }>()
  days.forEach((day, index) => {
    if (day.date) tripDayByDate.set(day.date, { day, index })
  })

  const sortedDates = [...tripDayByDate.keys()].sort()
  const todayKey = new Date().toISOString().slice(0, 10)
  const [firstY, firstM] = (sortedDates[0] ?? todayKey).split("-").map(Number)
  const [lastY, lastM] = (sortedDates[sortedDates.length - 1] ?? todayKey).split("-").map(Number)

  const minMonthIdx = firstY * 12 + (firstM - 1)
  const maxMonthIdx = lastY * 12 + (lastM - 1)

  const [monthIdx, setMonthIdx] = useState(minMonthIdx)
  const [selectedDate, setSelectedDate] = useState<string | null>(null)

  const year = Math.floor(monthIdx / 12)
  const month = monthIdx % 12
  const leadingBlanks = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()

  const monthLabel = new Date(year, month, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  })

  const selected = selectedDate ? tripDayByDate.get(selectedDate) : undefined

  return (
    <div
      role="presentation"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Save to a trip day"
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h3 className="text-base font-semibold text-slate-900">
            Save "{widget.title}" to a day
          </h3>
          <button
            onClick={onClose}
            aria-label="Close"
            className="cursor-pointer text-slate-400 hover:text-slate-600"
          >
            <X size={18} />
          </button>
        </div>

        {/* Month navigation */}
        <div className="mb-3 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setMonthIdx((i) => i - 1)}
            disabled={monthIdx <= minMonthIdx}
            aria-label="Previous month"
            className="cursor-pointer rounded-full p-1.5 text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <span className="text-sm font-semibold text-slate-900">{monthLabel}</span>
          <button
            type="button"
            onClick={() => setMonthIdx((i) => i + 1)}
            disabled={monthIdx >= maxMonthIdx}
            aria-label="Next month"
            className="cursor-pointer rounded-full p-1.5 text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {/* Weekday headers */}
        <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-400">
          {WEEKDAYS.map((d) => (
            <div key={d} className="py-1">{d}</div>
          ))}
        </div>

        {/* Date grid */}
        <div className="mt-1 grid grid-cols-7 gap-1">
          {Array.from({ length: leadingBlanks }).map((_, i) => (
            <div key={`blank-${i}`} />
          ))}

          {Array.from({ length: daysInMonth }).map((_, i) => {
            const dayNum = i + 1
            const key = toDateKey(year, month, dayNum)
            const tripDay = tripDayByDate.get(key)
            const isSelected = selectedDate === key

            return (
              <button
                key={key}
                type="button"
                disabled={!tripDay}
                onClick={() => setSelectedDate(key)}
                aria-label={tripDay ? `Day ${tripDay.index + 1}, ${key}` : `${key} (not in trip)`}
                aria-pressed={isSelected}
                className={[
                  "aspect-square rounded-lg text-sm transition",
                  !tripDay
                    ? "cursor-not-allowed text-slate-300"
                    : isSelected
                      ? "cursor-pointer bg-amber-400 font-bold text-slate-950 ring-2 ring-amber-500"
                      : "cursor-pointer bg-amber-50 font-semibold text-slate-900 hover:bg-amber-100",
                ].join(" ")}
              >
                {dayNum}
              </button>
            )
          })}
        </div>

        <p className="mt-3 h-5 text-center text-xs text-slate-500">
          {selected ? `Day ${selected.index + 1} selected` : "Pick a highlighted day"}
        </p>

        <button
          onClick={() => selected && onConfirm(selected.day)}
          disabled={!selected}
          className="mt-2 w-full cursor-pointer rounded-xl bg-amber-400 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Save
        </button>
      </div>
    </div>
  )
}