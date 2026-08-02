'use client'

import { useOptimistic, useState, useTransition } from 'react'
import Link from 'next/link'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { moveStage } from './actions'
import { useToast } from '@/components/toast'
import { SOURCE_LABEL, STAGE_LABEL, STALE_DAYS, STAGES, type Stage } from '@/lib/types'

export type Card = {
  applicationId: string
  candidateId: string
  name: string
  title: string | null
  email: string | null
  phone: string | null
  jobTitle: string
  stage: Stage
  source: string | null
  rejectReason: string | null
  score: number | null
  screeningId: string | null
  appliedAt: string
  daysInStage: number
  interviewAt: string | null
}

const COLUMNS: { key: Stage; label: string }[] = [
  { key: 'applied', label: STAGE_LABEL.applied },
  { key: 'screening', label: STAGE_LABEL.screening },
  { key: 'prescreen_call', label: STAGE_LABEL.prescreen_call },
  { key: 'first_interview', label: STAGE_LABEL.first_interview },
  { key: 'offer', label: STAGE_LABEL.offer },
]

export function Board({ cards }: { cards: Card[] }) {
  const [optimistic, applyOptimistic] = useOptimistic(cards, (state, patch: { id: string; stage: Stage }) =>
    state.map((card) => (card.applicationId === patch.id ? { ...card, stage: patch.stage, daysInStage: 0 } : card)),
  )
  const [, startTransition] = useTransition()
  const [dragging, setDragging] = useState<Card | null>(null)
  const [over, setOver] = useState<Stage | null>(null)
  const [askReason, setAskReason] = useState<Card | null>(null)
  const toast = useToast()

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  const commit = (id: string, stage: Stage, reason?: string) => {
    const card = optimistic.find((c) => c.applicationId === id)
    const from = card?.stage
    startTransition(async () => {
      applyOptimistic({ id, stage })
      try {
        await moveStage(id, stage, reason)
        toast(
          'success',
          `ย้าย ${card?.name ?? 'ผู้สมัคร'} ไป ${STAGE_LABEL[stage]}`,
          from ? `จาก ${STAGE_LABEL[from]}` : undefined,
          from ? { label: 'ย้อนกลับ', onClick: () => commit(id, from) } : undefined,
        )
      } catch (e) {
        // optimistic state จะถูกม้วนกลับเองเมื่อ transition จบ เพราะ props ฝั่ง server ไม่เปลี่ยน
        toast('error', 'ย้าย stage ไม่สำเร็จ', `${e instanceof Error ? e.message : ''} — บอร์ดถูกย้อนกลับแล้ว`)
      }
    })
  }

  const onDragEnd = ({ active, over: target }: DragEndEvent) => {
    setDragging(null)
    setOver(null)
    if (!target) return
    const stage = String(target.id) as Stage
    const card = optimistic.find((c) => c.applicationId === active.id)
    if (!card || card.stage === stage) return
    if (stage === 'rejected') return setAskReason(card) // ต้องมีเหตุผลก่อนถึงจะบันทึก
    commit(card.applicationId, stage)
  }

  const onDragStart = ({ active }: DragStartEvent) =>
    setDragging(optimistic.find((c) => c.applicationId === active.id) ?? null)

  const byStage = (stage: Stage) => optimistic.filter((card) => card.stage === stage)

  return (
    <DndContext
      // ต้องกำหนด id เอง ไม่งั้น dnd-kit สุ่ม aria-describedby คนละค่าระหว่าง server กับ client → hydration mismatch
      id="tracker-board"
      sensors={sensors}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragOver={({ over: target }) => setOver(target ? (String(target.id) as Stage) : null)}
      onDragCancel={() => (setDragging(null), setOver(null))}
    >
      <div className="mx-auto grid max-w-[1440px] items-start gap-3 overflow-x-auto px-4 py-4 lg:grid-cols-6 lg:px-6">
        {COLUMNS.map((column) => (
          <Column
            key={column.key}
            stage={column.key}
            label={column.label}
            cards={byStage(column.key)}
            active={over === column.key}
            dragging={Boolean(dragging)}
            onSelect={commit}
          />
        ))}

        <div className="flex min-w-[200px] flex-col gap-2">
          <div className="flex items-center gap-1.5 px-0.5">
            <div className="text-[12.5px] font-semibold">Hired / Rejected</div>
            <div className="rounded-[3px] bg-line px-1.5 font-mono text-[11.5px] text-muted">
              {byStage('hired').length} / {byStage('rejected').length}
            </div>
          </div>
          <div className="flex min-h-[420px] flex-col gap-2 rounded-lg border border-line bg-subtle p-2">
            <DropZone stage="hired" active={over === 'hired'} visible={Boolean(dragging)} label="รับเข้าทำงาน" />
            <DropZone stage="rejected" active={over === 'rejected'} visible={Boolean(dragging)} label="ไม่ผ่าน" />
            {[...byStage('hired'), ...byStage('rejected')].map((card) => (
              <ClosedCard key={card.applicationId} card={card} />
            ))}
          </div>
        </div>
      </div>

      <DragOverlay dropAnimation={null}>
        {dragging && (
          <div className="w-[212px] rotate-[-2.2deg] rounded-md border border-accent bg-card px-2.5 py-2 shadow-[var(--shadow-pop)]">
            <CardBody card={dragging} />
            {over && over !== dragging.stage && (
              <div className="border-t border-line pt-1.5 text-[11px] text-accent">
                ย้ายไป {STAGE_LABEL[over]}
              </div>
            )}
          </div>
        )}
      </DragOverlay>

      {askReason && (
        <RejectDialog
          card={askReason}
          onCancel={() => setAskReason(null)}
          onConfirm={(reason) => {
            commit(askReason.applicationId, 'rejected', reason)
            setAskReason(null)
          }}
        />
      )}
    </DndContext>
  )
}

function Column({
  stage,
  label,
  cards,
  active,
  dragging,
  onSelect,
}: {
  stage: Stage
  label: string
  cards: Card[]
  active: boolean
  dragging: boolean
  onSelect: (id: string, stage: Stage) => void
}) {
  const { setNodeRef } = useDroppable({ id: stage })

  return (
    <div className="flex min-w-[200px] flex-col gap-2">
      <div className="flex items-center gap-1.5 px-0.5">
        <div className={`text-[12.5px] font-semibold ${active ? 'text-accent' : ''}`}>{label}</div>
        <div
          className={`rounded-[3px] px-1.5 font-mono text-[11.5px] ${
            active ? 'bg-accent text-on-solid' : 'bg-line text-muted'
          }`}
        >
          {cards.length}
        </div>
        <div className="flex-1" />
        {active && <div className="text-[11px] font-semibold text-accent">วางที่นี่</div>}
      </div>
      <div
        ref={setNodeRef}
        className={`flex min-h-[420px] flex-col gap-2 rounded-lg border p-2 transition-colors ${
          active ? 'border-dashed border-accent bg-accent-soft' : 'border-line bg-subtle'
        }`}
      >
        {active && <div className="h-[74px] rounded-md border border-dashed border-accent bg-accent-soft" />}
        {cards.map((card) => (
          <DraggableCard key={card.applicationId} card={card} onSelect={onSelect} />
        ))}
        {!cards.length && !dragging && (
          <div className="px-1 pt-1 text-center text-[11.5px] text-faint">ยังไม่มีใบสมัครใน stage นี้</div>
        )}
      </div>
    </div>
  )
}

function DropZone({ stage, active, visible, label }: { stage: Stage; active: boolean; visible: boolean; label: string }) {
  const { setNodeRef } = useDroppable({ id: stage })
  if (!visible) return <div ref={setNodeRef} className="h-0" />
  return (
    <div
      ref={setNodeRef}
      className={`flex h-10 items-center justify-center rounded-md border border-dashed text-[12px] ${
        active ? 'border-accent bg-accent-soft font-semibold text-accent' : 'border-line-strong text-faint'
      }`}
    >
      {label}
    </div>
  )
}

function DraggableCard({ card, onSelect }: { card: Card; onSelect: (id: string, stage: Stage) => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: card.applicationId })
  const stale = card.daysInStage > STALE_DAYS

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`flex cursor-grab flex-col gap-1.5 rounded-lg border border-l-[3px] bg-card px-3 py-2.5 shadow-[var(--shadow-card)] transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)] active:cursor-grabbing ${
        stale ? 'border-warn border-l-warn' : 'border-line border-l-accent/60'
      } ${isDragging ? 'opacity-40' : ''}`}
    >
      <CardBody card={card} />

      {card.interviewAt && (
        <div className="border-t border-line pt-1.5 text-[11px] text-accent">
          นัดแล้ว ·{' '}
          {new Date(card.interviewAt).toLocaleString('th-TH', {
            weekday: 'short',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </div>
      )}

      <div className="flex items-center gap-1.5 border-t border-line pt-1.5">
        {card.screeningId ? (
          <Link
            href={`/score-card/${card.screeningId}`}
            className="text-[11px] font-semibold no-underline"
            onPointerDown={(e) => e.stopPropagation()}
          >
            ดูผลประเมิน CV
          </Link>
        ) : (
          <span className="text-[11px] text-faint">ยังไม่ได้ประเมิน CV</span>
        )}
        <div className="flex-1" />
        {/* fallback สำหรับมือถือที่ลากไม่ถนัด */}
        <select
          aria-label="ย้าย stage"
          value={card.stage}
          onPointerDown={(e) => e.stopPropagation()}
          onChange={(e) => onSelect(card.applicationId, e.target.value as Stage)}
          className="rounded border border-line-strong bg-card px-1 text-[11px] text-muted lg:hidden"
        >
          {STAGES.map((stage) => (
            <option key={stage} value={stage}>
              {STAGE_LABEL[stage]}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}

function CardBody({ card }: { card: Card }) {
  const stale = card.daysInStage > STALE_DAYS
  return (
    <>
      <div className="flex items-center gap-1.5">
        <div className="flex size-5 flex-none items-center justify-center rounded-full bg-accent-soft text-[9px] font-semibold text-accent">
          {card.name.slice(0, 2)}
        </div>
        <div className="truncate text-[13px] font-semibold">{card.name}</div>
      </div>
      <div className="truncate text-[11.5px] text-faint">{card.jobTitle}</div>
      <div className="flex items-center gap-1.5">
        {card.score != null && (
          <span
            className={`rounded-md px-1.5 py-px font-mono text-[12px] font-semibold ${
              card.score >= 8
                ? 'bg-good-soft text-good'
                : card.score >= 6
                  ? 'bg-accent-soft text-accent'
                  : 'bg-warn-soft text-warn'
            }`}
          >
            {card.score.toFixed(1)}
          </span>
        )}
        {card.source && (
          <span className="rounded-[3px] border border-line px-1 text-[10.5px] text-muted">
            {SOURCE_LABEL[card.source] ?? card.source}
          </span>
        )}
        <div className="flex-1" />
        {stale ? (
          <span className="flex items-center gap-1 rounded-[3px] bg-warn-soft px-1 font-mono text-[11px] text-warn">
            <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M12 3l9 16H3z" />
              <path d="M12 9v4" />
            </svg>
            {card.daysInStage} ว.
          </span>
        ) : (
          <span className="font-mono text-[11px] text-faint">{card.daysInStage} ว.</span>
        )}
      </div>
    </>
  )
}

function ClosedCard({ card }: { card: Card }) {
  const hired = card.stage === 'hired'
  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-line bg-card px-2.5 py-2 opacity-80">
      <div className="flex items-center gap-1.5">
        <div
          className={`flex size-5 flex-none items-center justify-center rounded-full text-[9px] font-semibold ${
            hired ? 'bg-good-soft text-good' : 'bg-danger-soft text-danger'
          }`}
        >
          {card.name.slice(0, 2)}
        </div>
        <div className="truncate text-[13px] font-semibold">{card.name}</div>
      </div>
      <div className="truncate text-[11.5px] text-faint">{card.jobTitle}</div>
      <div className="flex items-center gap-1.5">
        <span
          title={card.rejectReason ?? undefined}
          className={`max-w-[130px] truncate rounded-[3px] px-1.5 text-[10.5px] font-semibold ${
            hired ? 'bg-good-soft text-good' : 'bg-danger-soft text-danger'
          }`}
        >
          {hired ? 'รับแล้ว' : (card.rejectReason ?? 'ไม่ผ่าน')}
        </span>
        <div className="flex-1" />
        <span className="font-mono text-[11px] text-faint">
          {new Date(card.appliedAt).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })}
        </span>
      </div>
    </div>
  )
}

function RejectDialog({
  card,
  onCancel,
  onConfirm,
}: {
  card: Card
  onCancel: () => void
  onConfirm: (reason: string) => void
}) {
  const [reason, setReason] = useState('')
  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/50 p-4">
      <div className="flex w-full max-w-sm flex-col gap-3 rounded-lg border border-line bg-card p-4">
        <div className="text-[14px] font-semibold">ไม่ผ่าน — {card.name}</div>
        <div className="text-[12.5px] text-muted">
          บันทึกเหตุผลไว้ด้วย จะได้ไม่ถูกดึงกลับมาใน sourcing รอบหน้า และทีมอ่านย้อนหลังได้
        </div>
        <textarea
          autoFocus
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="เช่น ขาดประสบการณ์ automation ระดับ production"
          className="w-full resize-y rounded-md border border-line-strong bg-subtle px-2.5 py-2 text-[12.5px] outline-none focus:border-accent"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-8 cursor-pointer rounded-md border border-line-strong px-3 text-[12.5px] text-muted"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            onClick={() => onConfirm(reason)}
            className="h-8 cursor-pointer rounded-md bg-danger px-3 text-[12.5px] font-semibold text-on-solid"
          >
            บันทึกว่าไม่ผ่าน
          </button>
        </div>
      </div>
    </div>
  )
}
