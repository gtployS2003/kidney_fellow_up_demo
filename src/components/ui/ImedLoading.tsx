import { motion } from 'framer-motion';
import { KidneyBuddy } from '@/components/brand/KidneyBuddy';
import { IMED_DELAY_MS } from '@/services/api/client';
import { cn } from '@/lib/format';

/** สถานะกำลังดึงข้อมูลจาก iMed API (แทน skeleton ในส่วนที่ข้อมูลมาจาก iMed) */
export function ImedLoading({ what = 'ข้อมูล', api, className }: { what?: string; api?: string; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={cn('flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-8 text-center', className)}>
      <KidneyBuddy pose="loading" size={140} label="กำลังดึงข้อมูล" />
      <div>
        <p className="text-[15px] font-bold">กำลังดึง{what}จาก iMed…</p>
        <p className="text-[12.5px] text-slate-500">{api ? `${api} · ` : ''}รอสักครู่ ข้อมูลไม่ได้เก็บในระบบ KT ดึงใหม่ทุกครั้งที่เปิด</p>
      </div>
      <div className="h-1.5 w-full max-w-[280px] overflow-hidden rounded-full bg-slate-100">
        <motion.div className="h-full rounded-full bg-primary" initial={{ width: '4%' }} animate={{ width: '92%' }} transition={{ duration: IMED_DELAY_MS / 1000, ease: 'easeOut' }} />
      </div>
    </div>
  );
}
