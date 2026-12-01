import { SuccessDialog } from '@/components/brand/BuddyStates';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, CircleCheck, CircleMinus, CircleX, ClipboardList, Clock, Database, Link2, Pencil, Save } from 'lucide-react';
import type { MatchResult, MatchingInProgressDto, PairChecklistDto } from '@/types';
import { useCrumbs } from '@/components/layout/crumbs';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { DataTag, Textarea } from '@/components/ui/Form';
import { EmptyState } from '@/components/ui/EmptyState';
import { ImedLoading } from '@/components/ui/ImedLoading';
import { Segmented } from '@/components/ui/Segmented';
import { Badge, TONES } from '@/components/ui/Badge';
import { useAsync } from '@/hooks/useAsync';
import { checklistSummary, matchingApi } from '@/services/api/matchingApi';
import { cn, durationSince } from '@/lib/format';
import { ExportMenu, ModeToggle, PreviewCanvas, PrintArea, type ViewMode } from '@/components/forms/PreviewExport';
import { PreKtChecklistPaper } from '@/components/paper/PreKtChecklistPaper';
import { ChecklistColumn } from '@/components/checklist/ChecklistColumn';
import { QTag, elapsed, thaiDateTime } from '../components/shared';

type TypeFilter = 'all' | 'living' | 'redcross';
type Entry = { key: string; type: 'living'; pair: PairChecklistDto } | { key: string; type: 'redcross'; row: MatchingInProgressDto };

/**
 * กำลังจับคู่ — รวมทุกประเภทในรายการเดียว แยกด้วยป้าย/ตัวกรอง
 * · ผู้บริจาคมีชีวิต → Pre-KT evaluation checklist ดูอย่างเดียว (แพทย์แก้ไขในขั้นตอนก่อนผ่าตัดของผู้ป่วย)
 * · สภากาชาด → บันทึกผลจากสภากาชาด (เหมือนเดิม)
 */
export default function InProgress() {
  useCrumbs(['จับคู่ผู้บริจาค', 'กำลังจับคู่']);
  const [params] = useSearchParams();
  const prog = useAsync(() => matchingApi.inProgress(), []);
  const pairs = useAsync(() => matchingApi.pairs(), []);
  const [filter, setFilter] = useState<TypeFilter>(params.get('tab') === 'redcross' ? 'redcross' : params.get('tab') === 'living' ? 'living' : 'all');
  const [selKey, setSelKey] = useState<string | null>(params.get('pair') ? `L:${params.get('pair')}` : null);
  const [done, setDone] = useState<string | null>(null);
  const [received, setReceived] = useState<string | null>(null);

  const entries = useMemo<Entry[]>(() => [...(pairs.data ?? []).map((pair) => ({ key: `L:${pair.pairId}`, type: 'living' as const, pair })), ...(prog.data ?? []).map((row) => ({ key: `R:${row.recipientId}`, type: 'redcross' as const, row }))], [pairs.data, prog.data]);
  const counts = { living: pairs.data?.length ?? 0, redcross: prog.data?.length ?? 0 };
  const shown = entries.filter((e) => filter === 'all' || e.type === filter);
  const loading = prog.loading || pairs.loading;
  useEffect(() => {
    if (!loading && shown.length && !shown.find((e) => e.key === selKey)) setSelKey(shown[0].key);
  }, [loading, shown, selKey]);
  const sel = shown.find((e) => e.key === selKey);

  return (
    <>
      <PageHeader title="กำลังจับคู่" subtitle="ผู้ป่วยที่กำลังจับคู่ทั้งหมด แยกตามประเภท · ผู้บริจาคมีชีวิต: ดู Pre-KT checklist (แก้ไขได้ที่ขั้นตอนก่อนผ่าตัด) · สภากาชาด: บันทึกผลจากสภากาชาด" />
      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: `ทั้งหมด ${loading ? '…' : counts.living + counts.redcross}` },
            { value: 'living', label: `ผู้บริจาคมีชีวิต ${pairs.loading ? '…' : counts.living}` },
            { value: 'redcross', label: `สภากาชาด ${prog.loading ? '…' : counts.redcross}` },
          ]}
        />
        <span className="text-xs text-slate-400">ป้ายสีบอกประเภท</span>
      </div>
      <SuccessDialog open={!!received} onClose={() => setReceived(null)} title="บันทึกผล: ได้รับไต" desc={<>{received} → สถานะ “รอผ่าตัด” · บันทึกลงประวัติการจับคู่แล้ว</>} />
      <AnimatePresence>
        {done && (
          <motion.p initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
            ✓ บันทึกผลแล้ว: {done} · ดูได้ใน “ประวัติการจับคู่”
          </motion.p>
        )}
      </AnimatePresence>

      {loading ? (
        <ImedLoading what="รายการกำลังจับคู่และผล Pre-KT checklist" api="GetLabHD · GetDrugHD" className="min-h-[520px]" />
      ) : shown.length === 0 ? (
        <EmptyState icon={Clock} title="ไม่มีผู้ป่วยที่กำลังจับคู่" description="สภากาชาด: เริ่มจับคู่ได้จากหน้า “ค้นหาด้วย HLA”" action={<Button to="/clinical/matching/hla">ไปค้นหาด้วย HLA</Button>} />
      ) : (
        <div className="flex items-start gap-5">
          <div className="sticky top-24 flex w-[360px] shrink-0 flex-col gap-1.5 rounded-2xl border border-slate-200 bg-white p-2.5">
            <div className="flex items-center gap-2 px-1.5 py-1">
              <span className="flex-1 text-[13px] font-bold text-slate-600">กำลังจับคู่</span>
              <Badge label={`${shown.length} ราย`} tone={TONES.slate} />
            </div>
            {shown.map((e) => (
              <EntryCard key={e.key} e={e} on={e.key === selKey} onClick={() => setSelKey(e.key)} />
            ))}
          </div>
          {sel?.type === 'living' && <LivingDetail key={sel.key} pair={sel.pair} />}
          {sel?.type === 'redcross' && (
            <RedCrossDetail
              key={sel.key}
              sel={sel.row}
              onSaved={(name, result) => {
                setDone(`${name} → ${result === 'received' ? '“รอผ่าตัด”' : '“รอไตจากสภากาชาด”'}`);
                if (result === 'received') setReceived(name);
                setSelKey(null);
                prog.reload();
              }}
            />
          )}
        </div>
      )}
    </>
  );
}

function TypeTag({ type }: { type: Entry['type'] }) {
  return type === 'living' ? <Badge label="ผู้บริจาคมีชีวิต" tone={TONES.teal} /> : <Badge label="สภากาชาด" tone={TONES.orange} />;
}

function EntryCard({ e, on, onClick }: { e: Entry; on: boolean; onClick: () => void }) {
  const base = cn('flex flex-col gap-1 rounded-xl border p-3 text-left', on ? 'border-indigo-200 bg-indigo-50' : 'border-slate-200 hover:bg-slate-50');
  if (e.type === 'living') {
    const p = e.pair;
    const rs = checklistSummary(p.recipientItems);
    const ds = checklistSummary(p.donorItems);
    const fails = rs.fail + ds.fail;
    const allPass = rs.pass === rs.total && ds.pass === ds.total;
    return (
      <button type="button" onClick={onClick} className={base}>
        <span className="flex items-center gap-2">
          <span className={cn('min-w-0 flex-1 text-sm font-bold', on && 'text-indigo-800')}>{p.recipient.name}</span>
          <TypeTag type="living" />
          {fails > 0 ? <Badge label={`ไม่ผ่าน ${fails}`} tone={TONES.red} dot /> : allPass ? <Badge label="ผ่านครบ" tone={TONES.green} dot /> : null}
        </span>
        <span className="flex items-center gap-1.5 text-xs text-teal-700">
          <Link2 className="h-3 w-3" /> {p.donor.name} · {p.donor.relation}
        </span>
        <span className="flex items-center gap-1.5 text-[11.5px] text-slate-400">
          <ClipboardList className="h-3 w-3" /> Checklist ผู้รับ {rs.pass}/{rs.total} · ผู้บริจาค {ds.pass}/{ds.total}
        </span>
      </button>
    );
  }
  const r = e.row;
  const t = elapsed(r.startedAt);
  return (
    <button type="button" onClick={onClick} className={base}>
      <span className="flex items-center gap-2">
        <span className={cn('min-w-0 flex-1 text-sm font-bold', on && 'text-indigo-800')}>{r.name}</span>
        <TypeTag type="redcross" />
        <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium ${t.hot ? 'bg-red-100 text-red-700' : 'bg-orange-100 text-orange-700'}`}>{t.text}</span>
      </span>
      <span className="text-xs text-slate-500">
        HN {r.hn} · {r.bloodGroup}
        {r.rh} · PRA {r.pra ?? '—'}%
      </span>
      <span className="flex items-center gap-1.5 text-[11.5px] text-slate-400">
        <Clock className="h-3 w-3" /> เริ่ม {thaiDateTime(r.startedAt)} · {r.confirmedBy}
      </span>
    </button>
  );
}

// ======================= ผู้บริจาคมีชีวิต: checklist ดูอย่างเดียว =======================
function LivingDetail({ pair }: { pair: PairChecklistDto }) {
  const [mode, setMode] = useState<ViewMode>('edit');
  const rs = checklistSummary(pair.recipientItems);
  const ds = checklistSummary(pair.donorItems);
  const editTo = `/clinical/recipients/${pair.recipient.id}?sub=checklist`;
  return (
    <motion.div initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} className="flex min-w-0 flex-1 flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Who role="R" name={pair.recipient.name} meta={`ผู้รับ · HN ${pair.recipient.hn} · ${pair.recipient.sex === 'male' ? 'ชาย' : 'หญิง'} ${pair.recipient.age} ปี · ${pair.recipient.bloodGroup}${pair.recipient.rh}`} to={`/clinical/recipients/${pair.recipient.id}`} fg="#1d4ed8" bg="#dbeafe" />
          <Link2 className="h-[18px] w-[18px] text-teal-700" />
          <Who role="D" name={pair.donor.name} meta={`ผู้บริจาค · HN ${pair.donor.hn} · ${pair.donor.sex === 'male' ? 'ชาย' : 'หญิง'} ${pair.donor.age} ปี · ${pair.donor.bloodGroup}${pair.donor.rh}`} to={`/clinical/donors/${pair.donor.id}`} fg="#0f766e" bg="#ccfbf1" />
          <span className="flex-1" />
          <DataTag kind="his" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge label={`ผู้รับ: ผ่าน ${rs.pass} · ไม่ผ่าน ${rs.fail} · รอผล ${rs.waiting}`} tone={rs.fail ? TONES.red : TONES.slate} />
          <Badge label={`ผู้บริจาค: ผ่าน ${ds.pass} · ไม่ผ่าน ${ds.fail} · รอผล ${ds.waiting}`} tone={ds.fail ? TONES.red : TONES.slate} />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3.5 rounded-2xl border border-slate-200 bg-white px-4 py-3">
        <span className="grid h-10 w-10 place-items-center rounded-[10px] bg-indigo-50 text-brand-indigo">
          <ClipboardList className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold">Pre-KT evaluation check lists</p>
          <p className="text-[12.5px] text-slate-500">ผลจาก iMed + ผลตัดสินของแพทย์ · ดูอย่างเดียว · Preview / Export ได้</p>
        </div>
        <ModeToggle id="ip-checklist" mode={mode} onChange={setMode} editLabel="ดูรายการ" editIcon={ClipboardList} />
        <ExportMenu fileName={`Pre-KT-checklist-${pair.recipient.hn}-${pair.donor.hn}`} title="Pre-KT evaluation check lists" />
      </div>

      <PrintArea>
        <PreKtChecklistPaper pair={pair} />
      </PrintArea>
      {mode === 'preview' ? (
        <PreviewCanvas note="ผลตัดสินตามที่แพทย์บันทึกไว้ในขั้นตอนก่อนผ่าตัด">
          <PreKtChecklistPaper pair={pair} />
        </PreviewCanvas>
      ) : (
        <>
          <div className="grid items-start gap-3.5 xl:grid-cols-2">
            <ChecklistColumn title="Recipient" fg="#1d4ed8" bg="#eff6ff" items={pair.recipientItems} readOnly />
            <ChecklistColumn title="Donor" fg="#0f766e" bg="#f0fdfa" items={pair.donorItems} readOnly />
          </div>
          <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-slate-200 bg-white p-4">
            <Database className="h-3.5 w-3.5 text-slate-400" />
            <span className="min-w-0 flex-1 text-xs text-slate-400">ดูอย่างเดียว · อัปเดตจาก iMed ล่าสุด {thaiDateTime(pair.syncedAt)} · แพทย์บันทึกผลตัดสินที่ ทะเบียนประวัติ → ก่อนผ่าตัด → Pre-KT Checklist</span>

            <Button icon={Pencil} to={editTo}>
              แก้ไขในขั้นตอนก่อนผ่าตัด
            </Button>
          </div>
        </>
      )}
    </motion.div>
  );
}

function Who({ role, name, meta, to, fg, bg }: { role: string; name: string; meta: string; to: string; fg: string; bg: string }) {
  return (
    <Link to={to} className="flex items-center gap-2.5 hover:opacity-80">
      <span className="grid h-[38px] w-[38px] place-items-center rounded-[10px] text-xs font-bold" style={{ background: bg, color: fg }}>
        {role}
      </span>
      <span>
        <span className="block text-[14.5px] font-bold">{name}</span>
        <span className="block text-xs text-slate-500">{meta}</span>
      </span>
    </Link>
  );
}

// ======================= สภากาชาด: บันทึกผล (เหมือนเดิม) =======================
const REASONS = ['Crossmatch positive', 'ข้อมูลไม่ตรงกับผู้ป่วย', 'ผู้ป่วยไม่พร้อม (ติดเชื้อ / ไม่สบาย)', 'ติดต่อผู้ป่วยไม่ได้', 'ผู้ป่วยปฏิเสธ', 'อื่นๆ'];

function RedCrossDetail({ sel, onSaved }: { sel: MatchingInProgressDto; onSaved: (name: string, result: MatchResult) => void }) {
  const [result, setResult] = useState<MatchResult | null>(null);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const canSave = result && (result !== 'rejected' || reason) && !saving;

  async function save() {
    if (!result) return;
    setSaving(true);
    const text = result === 'rejected' ? [reason, note].filter(Boolean).join(' — ') : note || (result === 'received' ? 'ได้รับไต' : 'สภากาชาดยกเลิก');
    await matchingApi.recordResult(sel.recipientId, result, text);
    setSaving(false);
    onSaved(sel.name, result);
  }

  return (
    <motion.div key={sel.recipientId} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} className="flex min-w-0 flex-1 flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <Link to={`/clinical/recipients/${sel.recipientId}`} className="text-[17px] font-bold hover:text-primary">
            {sel.name}
          </Link>
          <Badge label="กำลังจับคู่ (สภากาชาด)" tone={TONES.orange} dot />
        </div>
        <p className="text-[13px] text-slate-500">
          HN {sel.hn} · {sel.sex === 'male' ? 'ชาย' : 'หญิง'} {sel.age} ปี · {sel.bloodGroup}
          {sel.rh} · PRA {sel.pra ?? '—'}% · รอไต {durationSince(sel.waitingSince)}
        </p>
        <div className="grid grid-cols-3 gap-3 rounded-[10px] bg-slate-50 px-3 py-2.5">
          {[
            ['เริ่มจับคู่', thaiDateTime(sel.startedAt)],
            ['ผู้ยืนยัน', sel.confirmedBy],
            ['ระยะเวลา', elapsed(sel.startedAt).text],
          ].map(([k, v]) => (
            <div key={k}>
              <p className="text-[11.5px] text-slate-400">{k}</p>
              <p className="text-[13.5px] font-semibold">{v}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="flex-1 text-base font-bold">บันทึกผลจากสภากาชาด</h3>
          <QTag>ให้พยาบาลบันทึกเองหรือไม่ — รอถามหน้างาน</QTag>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {(
            [
              ['received', CircleCheck, 'ได้รับไต', '→ สถานะ “รอผ่าตัด”', '#16a34a', '#dcfce7', '#f0fdf4', '#22c55e'],
              ['notReceived', CircleMinus, 'ไม่ได้รับ / ยกเลิก', '→ กลับไป “รอไตจากสภากาชาด”', '#475569', '#e2e8f0', '#f8fafc', '#94a3b8'],
              ['rejected', CircleX, 'ปฏิเสธ', 'ฝั่งเราพบปัญหา · ระบุเหตุผล', '#dc2626', '#fee2e2', '#fef2f2', '#ef4444'],
            ] as const
          ).map(([k, Icon, t, sub, fg, ibg, sbg, bd]) => {
            const on = result === k;
            return (
              <motion.button
                key={k}
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setResult(k)}
                className="flex flex-col items-center gap-1.5 rounded-xl px-3 py-5"
                style={{
                  background: on ? sbg : '#fff',
                  border: `${on ? 2 : 1.5}px solid ${on ? bd : '#e2e8f0'}`,
                }}
              >
                <span className="grid h-10 w-10 place-items-center rounded-full" style={{ background: ibg, color: fg }}>
                  <Icon className="h-5 w-5" />
                </span>
                <span className="text-[14.5px] font-bold">{t}</span>
                <span className="text-xs text-slate-500">{sub}</span>
              </motion.button>
            );
          })}
        </div>
        <AnimatePresence initial={false}>
          {result === 'rejected' && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <p className="mb-2 text-[13px] font-medium text-slate-700">
                เหตุผลที่ปฏิเสธ <span className="font-bold text-red-600">*</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {REASONS.map((x) => (
                  <button key={x} type="button" onClick={() => setReason(x)} className={cn('rounded-lg border px-3 py-1.5 text-[13px]', reason === x ? 'border-red-400 bg-red-50 font-semibold text-red-700' : 'border-slate-300 text-slate-700 hover:border-slate-400')}>
                    {x}
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-slate-700">หมายเหตุ</span>
          <Textarea className="!min-h-[64px]" value={note} onChange={(e) => setNote(e.target.value)} placeholder="เช่น ผล crossmatch / ข้อความที่สภากาชาดแจ้ง" />
        </label>
        {result && (
          <p className="flex items-center gap-2 rounded-[10px] bg-slate-50 px-3 py-2.5 text-[12.5px] text-slate-600">
            <ArrowRight className="h-4 w-4" /> หลังบันทึก: ผู้ป่วย
            {result === 'received' ? 'เปลี่ยนเป็น “รอผ่าตัด”' : 'กลับไปสถานะ “รอไตจากสภากาชาด”'} และบันทึกลงประวัติการจับคู่
          </p>
        )}
        <div className="flex justify-end gap-2.5">
          <Button variant="secondary" onClick={() => setResult(null)}>
            ยกเลิก
          </Button>
          <Button icon={Save} disabled={!canSave} onClick={save}>
            {saving ? 'กำลังบันทึก…' : 'บันทึกผล'}
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
