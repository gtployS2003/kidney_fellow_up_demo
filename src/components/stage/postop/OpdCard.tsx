import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Activity } from 'lucide-react';
import type { PersonKind, PersonRef } from '@/types';
import { imedApi, type OpdCardDto } from '@/services/api/imedApi';
import { opdNoteApi, type OpdNote } from '@/services/api/opdNoteApi';
import { FormShell } from '@/components/forms/FormShell';
import { ImedLoading } from '@/components/ui/ImedLoading';
import { OpdCardSheet } from '@/components/paper/OpdCardSheet';
import { socialOf } from '@/components/paper/OpdCardTop';
import { recipientApi } from '@/services/api/recipientApi';
import { donorApi } from '@/services/api/donorApi';
import { useAsync } from '@/hooks/useAsync';
import { cn, thaiDate } from '@/lib/format';
import { Chip, ImedNotice, VCard } from './opdBits';

/**
 * 1 ติดตาม OPD · OPD card KT (ผู้รับและผู้บริจาค — ฟอร์มเดียวกัน)
 * หน้าจอแสดงเป็นตารางเดียวกับแบบฟอร์ม Word ของหน้างาน (OpdCardSheet)
 * ข้อมูลดึงจาก iMed · ช่องที่กรอกในระบบ: Clinical note, การรักษาเพิ่มเติม, นัดติดตามอาการ, คำแนะนำหลังตรวจ, Additional treatment
 */
export function OpdCard({ person, kind = 'recipient' }: { person: PersonRef; kind?: PersonKind }) {
  /** Social history จากแบบฟอร์มลงทะเบียน (ระบบ KT) */
  const { data: social } = useAsync<string>(async () => socialOf((await (kind === 'donor' ? donorApi.get(person.id) : recipientApi.get(person.id)))?.registration), [person.id, kind]);
  const { data } = useAsync<OpdCardDto>(() => imedApi.opdCard(person, kind), [person.id, kind]);
  const [idx, setIdx] = useState(0);
  const [all, setAll] = useState(false);
  const v = data?.visits[idx];
  const { data: loaded } = useAsync<OpdNote | null>(() => (v ? opdNoteApi.get(kind, person.id, v.vn, idx === 0) : Promise.resolve(null)), [v?.vn]);
  const [note, setNote] = useState<OpdNote | null>(null);
  useEffect(() => setNote(loaded ?? null), [loaded]);

  if (!data) return <ImedLoading what="OPD card KT" api="GetListVisitHD · GetVitalSignHD · GetLabHDResult · GetDrugHD" />;
  if (!v) return <ImedNotice text="ยังไม่มีข้อมูลการตรวจ OPD ใน iMed" />;
  const shown = all ? data.visits : data.visits.slice(0, 4);
  const n = note && note.vn === v.vn ? note : null;
  const set = (patch: Partial<OpdNote>) => setNote((x) => (x ? { ...x, ...patch } : x));

  return (
    <FormShell
      title="OPD card Kidney Transplantation (Nephro)"
      desc={`โรงพยาบาลมหาวิทยาลัยนเรศวร · ตรวจ ${thaiDate(v.date)} ${v.time} น. · VN ${v.vn}`}
      icon={Activity}
      gradient={['#3b82f6', '#2563eb']}
      dateLabel={`วันที่ตรวจ · VN ${v.vn}`}
      date={v.date}
      savedInfo={n?.savedAt ? `บันทึกล่าสุด ${thaiDate(n.savedAt)} ${n.savedAt.slice(11, 16)} น. · ${n.savedBy}` : undefined}
      onSave={async () => {
        if (n) setNote(await opdNoteApi.save(kind, person.id, n));
      }}
    >
      {/* ครั้งที่มาตรวจ */}
      <VCard>
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold text-slate-900">ครั้งที่มาตรวจ</span>
          <Chip>{data.visits.length} ครั้ง</Chip>
          <span className="flex-1" />
          {data.visits.length > 4 && (
            <button type="button" onClick={() => setAll(!all)} className="text-xs font-semibold text-brand-indigo">
              {all ? 'ย่อ ▴' : 'ดูทั้งหมด ▾'}
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {shown.map((x, i) => (
            <button key={x.vn} type="button" onClick={() => setIdx(i)} className={cn('relative flex flex-col items-start rounded-[10px] border px-3 py-1.5 text-left', i === idx ? 'border-2 border-brand-indigo' : 'border-slate-200 hover:bg-slate-50')}>
              {i === idx && <motion.span layoutId="opd-card-visit" className="absolute inset-0 rounded-[8px] bg-indigo-50" />}
              <span className="relative text-[13px] font-bold text-slate-900">
                {thaiDate(x.date)} <span className="font-medium text-slate-500">{x.time} น.</span>
              </span>
              <span className="relative text-[11px] text-slate-500">
                VN {x.vn}
                {i === 0 && ' · ล่าสุด'}
              </span>
            </button>
          ))}
        </div>
      </VCard>

      {/* แบบฟอร์ม OPD card (ตารางเดียวกับต้นฉบับ) */}
      <motion.div key={v.vn} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="overflow-x-auto">
        <div className="flex min-w-[1080px] flex-col gap-3">
          {n ? <OpdCardSheet screen p={person} v={v} social={social ?? ''} edit={{ note: n, set }} /> : <OpdCardSheet screen p={person} v={v} social={social ?? ''} />}
        </div>
      </motion.div>

    </FormShell>
  );
}
