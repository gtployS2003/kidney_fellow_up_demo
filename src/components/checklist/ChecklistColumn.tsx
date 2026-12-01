import { AnimatePresence, motion } from 'framer-motion';
import { EyeOff, Hourglass } from 'lucide-react';
import type { ChecklistDecision, ChecklistItemDto } from '@/types';
import { TextInput } from '@/components/ui/Form';
import { cn } from '@/lib/format';

/** คอลัมน์ Pre-KT checklist (ผู้รับ / ผู้บริจาค): ผลจาก iMed + แพทย์ตัดสินผ่าน/ไม่ผ่านทีละข้อ */
/** readOnly: แสดงผลตัดสินเป็นป้าย (หน้า “กำลังจับคู่”) · แก้ไขได้เฉพาะในขั้นตอนก่อนผ่าตัด */
export function ChecklistColumn({ title, sub, fg, bg, items, onChange, readOnly }: { title: string; sub?: string; fg: string; bg: string; items: ChecklistItemDto[]; onChange?: (key: string, p: Partial<ChecklistItemDto>) => void; readOnly?: boolean }) {
  let lastGroup: string | undefined;
  return (
    <div className="overflow-hidden rounded-[14px] border border-slate-200 bg-white">
      <div className="flex items-center gap-2 px-3.5 py-2.5" style={{ background: bg }}>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold" style={{ color: fg }}>
            {title}
          </span>
          {sub && <span className="block truncate text-[11px] text-slate-500">{sub}</span>}
        </span>
        <span className="text-[11px] text-slate-500">D/M/Y · comment (iMed)</span>
        <span className={cn('text-right text-[11px] font-semibold text-slate-500', readOnly ? 'w-[72px]' : 'w-[118px]')}>{readOnly ? 'ผลตัดสิน' : 'แพทย์ตัดสิน'}</span>
      </div>
      {items.map((it) => {
        const head = it.group && it.group !== lastGroup ? it.group : null;
        lastGroup = it.group;
        return (
          <div key={it.key}>
            {head && <div className="border-t border-slate-100 bg-slate-50 px-3.5 py-1.5 text-xs font-bold text-slate-500">{head}</div>}
            <div className={cn('flex items-center gap-2.5 border-t border-slate-100 py-2 pr-3.5', it.group ? 'pl-[26px]' : 'pl-3.5', it.decision === 'fail' && 'bg-red-50', it.na && 'bg-slate-50/70')}>
              <div className="min-w-0 flex-1">
                <p className={cn('text-[12.5px] font-semibold', it.na && 'text-slate-400')}>{it.label}</p>
                {it.na ? (
                  <p className="text-[11px] text-slate-400">{it.key === 'others' ? '—' : it.key === 'psa' ? 'เฉพาะผู้ชาย' : 'เฉพาะผู้หญิง'}</p>
                ) : it.date ? (
                  <p className="text-[11px] text-slate-500">
                    {it.date
                      .split('-')
                      .reverse()
                      .join('/')
                      .replace(/\/(\d{4})$/, (_, y) => `/${(Number(y) + 543) % 100}`)}
                    {it.comment && <span className={cn('ml-1.5', it.decision === 'fail' ? 'text-red-700' : 'text-slate-400')}>{it.comment}</span>}
                  </p>
                ) : null}
              </div>
              {it.na ? (
                <span className="flex items-center gap-1 text-[11.5px] text-slate-400">
                  <EyeOff className="h-3 w-3" /> N/A
                </span>
              ) : !it.date ? (
                <span className="flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                  <Hourglass className="h-3 w-3" /> รอผลจาก iMed
                </span>
              ) : readOnly ? (
                <DecisionTag value={it.decision} />
              ) : (
                <Decision value={it.decision} onChange={(d) => onChange?.(it.key, { decision: d })} />
              )}
            </div>
            <AnimatePresence initial={false}>
              {it.decision === 'fail' && readOnly && it.note && (
                <div key="note" className="bg-red-50 pb-2.5 pl-[26px] pr-3.5 text-[11.5px] font-medium text-red-700">
                  หมายเหตุแพทย์: {it.note}
                </div>
              )}
              {it.decision === 'fail' && !readOnly && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden bg-red-50">
                  <div className="flex flex-col gap-1.5 pb-2.5 pl-[26px] pr-3.5">
                    <TextInput className="!h-8 !border-red-300 !text-xs" placeholder="หมายเหตุแพทย์" value={it.note ?? ''} onChange={(e) => onChange?.(it.key, { note: e.target.value })} />
                    <span className="text-[10.5px] font-semibold text-amber-800">ไม่ผ่าน → แจ้งในสรุปก่อนเข้า MRB (2.1)</span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}

export function Decision({ value, onChange }: { value: ChecklistDecision; onChange: (v: ChecklistDecision) => void }) {
  return (
    <div className="flex w-[118px] gap-0.5 rounded-lg bg-slate-100 p-0.5">
      {(
        [
          ['pass', 'ผ่าน', '#16a34a'],
          ['fail', 'ไม่ผ่าน', '#ef4444'],
        ] as const
      ).map(([k, l, c]) => (
        <button key={k} type="button" onClick={() => onChange(value === k ? '' : k)} className={cn('flex-1 rounded-md py-1 text-[11.5px] transition-colors', value === k ? 'font-semibold text-white' : 'text-slate-400 hover:text-slate-600')} style={value === k ? { background: c } : undefined}>
          {l}
        </button>
      ))}
    </div>
  );
}

/** ป้ายผลตัดสิน (อ่านอย่างเดียว) */
export function DecisionTag({ value }: { value: ChecklistDecision }) {
  if (value === 'pass') return <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-[11px] font-semibold text-green-700">ผ่าน</span>;
  if (value === 'fail') return <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">ไม่ผ่าน</span>;
  return <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] text-slate-500">รอตัดสิน</span>;
}
