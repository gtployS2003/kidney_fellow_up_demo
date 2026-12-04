import type { ReactNode } from 'react';
import { Clock, type LucideIcon } from 'lucide-react';
import { cn, thaiDate } from '@/lib/format';

/** ส่วนประกอบที่ใช้ร่วมกันในหน้า ติดตาม OPD */
/** แถบแจ้ง “ดึงจาก iMed · ดูอย่างเดียว” */
export function ImedNotice({ updatedAt, text }: { updatedAt?: string; text?: string }) {
  return (
    <div className="flex items-center gap-2.5 rounded-2xl border border-cyan-200 bg-cyan-50 px-3.5 py-2.5 text-[12.5px] text-cyan-800">
      <Clock className="h-4 w-4 shrink-0 text-cyan-700" />
      <span>
        {text ?? 'ข้อมูลทั้งหมดดึงจาก iMed อัตโนมัติ (แพทย์/พยาบาลบันทึกใน iMed ตามปกติ) · หน้านี้ดูและพิมพ์ได้อย่างเดียว'}
        {updatedAt && ` · อัปเดตล่าสุด ${thaiDate(updatedAt)} ${updatedAt.slice(11, 16)} น.`}
      </span>
    </div>
  );
}

/** การ์ด + หัวข้อ (ไอคอน · ชื่อ · ป้ายที่มาจาก iMed) */
export function VCard({ icon: Icon, tint, fg, title, src, badge, children }: { icon?: LucideIcon; tint?: string; fg?: string; title?: string; src?: string; badge?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 rounded-[14px] border border-slate-200 bg-white px-4 py-3.5">
      {title && (
        <div className="flex items-center gap-2.5">
          {Icon && (
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px]" style={{ background: tint, color: fg }}>
              <Icon className="h-[18px] w-[18px]" />
            </span>
          )}
          <span className="text-[15px] font-bold text-slate-900">{title}</span>
          {badge}
          <span className="flex-1" />
          {src && <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[10.5px] font-semibold text-blue-700">{src}</span>}
        </div>
      )}
      {children}
    </section>
  );
}
export type ChipTone = 'slate' | 'green' | 'violet' | 'orange' | 'red' | 'blue' | 'amber';
export const Chip = ({ children, tone = 'slate', className }: { children: ReactNode; tone?: ChipTone; className?: string }) => (
  <span
    className={cn(
      'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold',
      { slate: 'bg-slate-100 text-slate-600', green: 'bg-green-100 text-green-700', violet: 'bg-violet-100 text-violet-700', orange: 'bg-orange-100 text-orange-700', red: 'bg-red-100 text-red-700', blue: 'bg-blue-100 text-blue-700', amber: 'bg-amber-100 text-amber-800' }[tone],
      className,
    )}
  >
    {children}
  </span>
);
