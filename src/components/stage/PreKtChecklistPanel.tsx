import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CircleCheck, ClipboardList, Database, Save } from 'lucide-react';
import type { ChecklistItemDto, PersonChecklistDto, PersonKind } from '@/types';
import { useAsync } from '@/hooks/useAsync';
import { checklistSummary, matchingApi } from '@/services/api/matchingApi';
import { ExportMenu, ModeToggle, PreviewCanvas, PrintArea, type ViewMode } from '@/components/forms/PreviewExport';
import { PreKtChecklistPaper } from '@/components/paper/PreKtChecklistPaper';
import { ChecklistColumn } from '@/components/checklist/ChecklistColumn';
import { ImedLoading } from '@/components/ui/ImedLoading';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/format';

const thaiDateTime = (iso: string) => new Date(iso).toLocaleString('th-TH', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });

/**
 * Pre-KT checklist ใน flow “ก่อนผ่าตัด” (ท้ายขั้นตอนย่อย · ดูประกอบ ไม่บังคับลำดับก่อน 2.1)
 * ผลตรวจดึงจาก iMed ทุกครั้ง · แพทย์กด ผ่าน / ไม่ผ่าน ทีละข้อ แล้วบันทึกผลการตัดสิน (kt.ChecklistDecision)
 * มีผู้บริจาคมีชีวิต → ทั้งคู่ (ชุดเดียวกันเมื่อเปิดจากหน้าผู้บริจาค) · ผู้รับที่รอสภากาชาด → เฉพาะผู้รับ
 */
export function PreKtChecklistPanel({ kind, id, initialMode, onSaved }: { kind: PersonKind; id: string; initialMode?: ViewMode; onSaved?: () => void }) {
  const q = useAsync(() => matchingApi.checklistFor(kind, id), [kind, id]);
  const [draft, setDraft] = useState<PersonChecklistDto | null>(null);
  const [mode, setMode] = useState<ViewMode>(initialMode ?? 'edit');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(false);
  useEffect(() => setDraft(q.data ? structuredClone(q.data) : null), [q.data]);

  const setItem = (side: 'recipientItems' | 'donorItems', key: string, patch: Partial<ChecklistItemDto>) => setDraft((d) => (d ? { ...d, [side]: d[side].map((x) => (x.key === key ? { ...x, ...patch } : x)) } : d));

  async function save() {
    if (!draft) return;
    setSaving(true);
    await matchingApi.savePair(draft);
    setSaving(false);
    setToast(true);
    onSaved?.();
    setTimeout(() => setToast(false), 2000);
  }

  const c = draft;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3.5 rounded-2xl border border-indigo-100 bg-indigo-50/70 px-5 py-3.5">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-600 text-white">
          <ClipboardList className="h-[22px] w-[22px]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[17px] font-bold text-indigo-800">Pre-KT evaluation checklist</p>
          <p className="text-[12.5px] text-slate-600">ผลตรวจจาก iMed + แพทย์ตัดสิน ผ่าน / ไม่ผ่าน · ดูประกอบ ไม่บังคับลำดับ{c?.donor ? ' · ใช้ร่วมกับหน้าผู้' + (kind === 'donor' ? 'รับ' : 'บริจาค') : ''}</p>
        </div>
        <ModeToggle id="preop-checklist" mode={mode} onChange={setMode} />
        {c && <ExportMenu fileName={`Pre-KT-checklist-${c.recipient.hn}${c.donor ? `-${c.donor.hn}` : ''}`} title="Pre-KT evaluation check lists" />}
      </div>

      {q.loading ? (
        <ImedLoading what="ผลตรวจ Pre-KT checklist" api="GetLabHD · GetDrugHD" />
      ) : !c ? (
        <EmptyState icon={ClipboardList} title="ไม่พบข้อมูล checklist" description="ยังไม่พบผู้รับที่ผูกกับรายการนี้" />
      ) : (
        <>
          <PrintArea>
            <PreKtChecklistPaper pair={c} />
          </PrintArea>
          {mode === 'preview' ? (
            <PreviewCanvas note="Preview ใช้ผลการตัดสินที่แสดงอยู่บนหน้าจอ · กด “บันทึกผลการตัดสิน” ในโหมดกรอกข้อมูลเพื่อบันทึกเข้าระบบ">
              <PreKtChecklistPaper pair={c} />
            </PreviewCanvas>
          ) : (
            <div className="flex flex-col gap-3.5 rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] font-bold text-slate-700">สรุป</span>
                <Sum label="ผู้รับ" items={c.recipientItems} />
                {c.donor && <Sum label="ผู้บริจาค" items={c.donorItems} />}
              </div>
              <div className={cn('grid items-start gap-3.5', c.donor && 'xl:grid-cols-2')}>
                <ChecklistColumn title="Recipient" sub={`${c.recipient.name} · HN ${c.recipient.hn}`} fg="#1d4ed8" bg="#eff6ff" items={c.recipientItems} onChange={(k, p) => setItem('recipientItems', k, p)} />
                {c.donor && <ChecklistColumn title="Donor" sub={`${c.donor.name} · HN ${c.donor.hn} · ${c.donor.relation}`} fg="#0f766e" bg="#f0fdfa" items={c.donorItems} onChange={(k, p) => setItem('donorItems', k, p)} />}
              </div>
              {!c.donor && <p className="text-xs text-slate-400">ผู้รับรายนี้ยังไม่มีผู้บริจาคมีชีวิต (รอไตจากสภากาชาด) จึงแสดงเฉพาะรายการของผู้รับ</p>}
              <PassRule c={c} />
              <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-3.5">
                <Database className="h-3.5 w-3.5 text-slate-400" />
                <span className="text-xs text-slate-400">ผลตรวจอัปเดตจาก iMed ล่าสุด {thaiDateTime(c.syncedAt)} · รายการที่รอผลจาก iMed ยังตัดสินไม่ได้</span>
                <span className="flex-1" />
                <AnimatePresence>
                  {toast && (
                    <motion.span initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="text-[13px] font-semibold text-green-700">
                      ✓ บันทึกแล้ว
                    </motion.span>
                  )}
                </AnimatePresence>
                <Button icon={Save} disabled={saving} onClick={save}>
                  {saving ? 'กำลังบันทึก…' : 'บันทึกผลการตัดสิน'}
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** กติกา “ตรวจผ่าน” อัตโนมัติ: ผ่านครบทุกข้อ (มีผู้บริจาค = ต้องผ่านครบทั้งคู่) + กรอก 1.1–1.5 / 1.1–1.4 ครบ */
function PassRule({ c }: { c: PersonChecklistDto }) {
  const r = checklistSummary(c.recipientItems);
  const d = c.donor ? checklistSummary(c.donorItems) : null;
  const all = r.pass === r.total && (!d || d.pass === d.total);
  const who = c.donor ? 'ผู้รับและผู้บริจาค' : 'ผู้รับ';
  return (
    <p className={cn('flex items-center gap-2 rounded-[10px] border px-3 py-2.5 text-[12.5px]', all ? 'border-green-300 bg-green-50 font-semibold text-green-800' : 'border-slate-200 bg-slate-50 text-slate-600')}>
      <CircleCheck className={cn('h-4 w-4 shrink-0', all ? 'text-green-600' : 'text-slate-400')} />
      {all
        ? `ผ่านครบทุกข้อแล้ว — เมื่อบันทึกผลการตัดสินและกรอกฟอร์ม Evaluation ครบ ${who}ย้ายเป็น “ตรวจผ่าน” อัตโนมัติ${c.donor ? ' (พร้อมกันทั้งคู่)' : ''}`
        : `เมื่อแพทย์ตัดสิน “ผ่าน” ครบทุกข้อ${c.donor ? ' ทั้งผู้รับและผู้บริจาค' : ''} และกรอกฟอร์ม Evaluation ครบ (ผู้รับ 1.1–1.5${c.donor ? ' · ผู้บริจาค 1.1–1.4' : ''}) → ${who}ย้ายเป็น “ตรวจผ่าน” อัตโนมัติ${c.donor ? ' พร้อมกัน' : ''}`}
    </p>
  );
}

function Sum({ label, items }: { label: string; items: ChecklistItemDto[] }) {
  const s = checklistSummary(items);
  return (
    <span className={cn('rounded-full px-2.5 py-[3px] text-xs font-medium', s.fail ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700')}>
      {label}: ผ่าน {s.pass} · ไม่ผ่าน {s.fail} · รอผล {s.waiting}
    </span>
  );
}
