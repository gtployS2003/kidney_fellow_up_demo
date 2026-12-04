import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CalendarClock, CalendarDays, Plus, ClipboardList, Droplet, FileText, FlaskConical, HeartPulse, History, ListChecks, MessageCircle, Microscope, Pencil, Pill, Stethoscope, TestTubes, Tablets, X } from 'lucide-react';
import type { PersonRef } from '@/types';
import { LAB_PENDING, type OpdCardVisit, type OpdLabRow } from '@/services/api/imedApi';
import { ADVICE, APPT_DRUGS, APPT_LABS, SUMMARY_DX, type Graft, type OpdNote, type OpdSummary } from '@/services/api/opdNoteApi';
import { cn, thaiDate } from '@/lib/format';
import * as calc from '@/lib/opdCalc';
import { Inp, SecHead, Tick } from './OpdCardTop';

/**
 * OPD card (หน้าจอ) — ตั้งแต่ Vital sign ถึง Additional treatment · โครงเดิมของแบบฟอร์ม (คอลัมน์/ลำดับเหมือนกระดาษ)
 * ไม่แสดงแหล่งข้อมูล · ช่องที่กรอกในระบบเป็นกล่องพิมพ์/ช่องติ๊ก พื้นขาว
 * ทุกชิ้นประกาศระดับโมดูล — ถ้าประกาศในฟังก์ชัน React ช่องพิมพ์จะหลุดโฟกัส
 */

// ---------- เกณฑ์ ----------
/** ช่วงอ้างอิง (เดโม — ของจริงใช้ช่วงจาก iMed) */
const REF: Record<string, [number | null, number | null]> = {
  BT: [36, 37.5], PR: [60, 100], RR: [12, 20],
  Hb: [12, 16], Hct: [36, 46], Plt: [150000, 450000], Ferritin: [13, 150], TSAT: [20, 50], TIBC: [250, 450], PTT: [25, 35],
  BUN: [7, 20], Cr: [0.5, 1.1], 'GFR CKD-EPI': [60, null], Na: [135, 145], K: [3.5, 5.1], Cl: [98, 107], 'HCO3⁻': [22, 29], Ca: [8.6, 10.3], 'PO4⁻': [2.5, 4.5], Mg: [1.7, 2.4], Uric: [2.6, 6.0],
  FBS: [70, 100], HbA1C: [null, 6.4], Chol: [null, 200], TG: [null, 150], HDL: [40, null], LDL: [null, 130], Alb: [3.5, 5.2], Glob: [2.0, 3.5], ALP: [40, 129], iPTH: [15, 65], '25-OH vitD': [30, 100],
};
/** เป้าระดับยา (เดโม — ของจริงใช้เป้าที่ตั้งตอนกลับบ้าน) */
const TARGET: Partial<Record<'tac' | 'csa' | 'srl' | 'evl', [number, number]>> = { tac: [8, 10] };
function flagOf(key: string, val?: string): 'H' | 'L' | null {
  if (!val || val === LAB_PENDING) return null;
  if (key === 'BP') {
    const [sy, dia] = val.split('/').map(Number);
    return sy >= 140 || dia >= 90 ? 'H' : null;
  }
  const r = REF[key];
  const x = parseFloat(val.replace(/,/g, ''));
  if (!r || !Number.isFinite(x)) return null;
  return r[0] !== null && x < r[0] ? 'L' : r[1] !== null && x > r[1] ? 'H' : null;
}
const tone = (f: 'H' | 'L' | null) => (f === 'H' ? 'text-red-700' : f === 'L' ? 'text-amber-700' : 'text-slate-900');
const short = (iso: string) => new Date(iso).toLocaleDateString('th-TH', { day: '2-digit', month: 'short', year: '2-digit' });

// ---------- ชิ้นส่วน ----------
function Col({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('min-w-0 border-l border-slate-200 px-3.5 pb-4 pt-3 first:border-l-0', className)}>{children}</div>;
}
const Dash = () => <span className="font-semibold text-slate-300">—</span>;
const Pending = () => <span className="rounded bg-amber-100 px-1.5 text-[11px] font-semibold text-amber-800">รอผล</span>;
/** ค่า (ว่าง = ขีด · รอผล = ป้าย) */
function Val({ v, f, className }: { v?: string; f?: 'H' | 'L' | null; className?: string }) {
  if (!v) return <Dash />;
  if (v === LAB_PENDING) return <Pending />;
  return <span className={cn('font-bold', tone(f ?? null), className)}>{v}</span>;
}
/** แถว ป้าย … ค่า หน่วย (+ วันที่ผล ถ้าไม่ใช่วันตรวจ) */
function LabLine({ k, v, u, date, flagKey }: { k: ReactNode; v?: string; u?: string; date?: string; flagKey?: string }) {
  return (
    <div className="flex items-baseline gap-1.5 border-b border-dashed border-slate-100 py-[3px] text-[12.5px] last:border-b-0">
      <span className="whitespace-nowrap text-slate-500">{k}</span>
      {date && <span className="whitespace-nowrap text-[10.5px] text-slate-400">{short(date)}</span>}
      <span className="ml-auto whitespace-nowrap text-right">
        <Val v={v} f={flagOf(flagKey ?? (typeof k === 'string' ? k : ''), v)} />
      </span>
      <span className="w-[46px] shrink-0 whitespace-nowrap text-[10.5px] text-slate-400">{u}</span>
    </div>
  );
}
const Group = ({ children, first }: { children: ReactNode; first?: boolean }) => <div className={cn('mb-0.5 text-[11px] font-bold tracking-wide text-slate-400', !first && 'mt-2')}>{children}</div>;
function Area({ value, onChange, rows, placeholder }: { value: string; onChange?: (s: string) => void; rows: number; placeholder?: string }) {
  if (!onChange) return <div className="min-h-[40px] whitespace-pre-wrap text-[13px] text-slate-900">{value || <Dash />}</div>;
  return (
    <textarea
      value={value}
      rows={rows}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className="w-full resize-y rounded-[10px] border border-slate-300 bg-white px-3 py-2 text-[13px] leading-6 text-slate-900 outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
    />
  );
}

// ---------- แถว 3: Vital sign | Cr, eGFR | Clinical note | PE | Pharmacist ----------
function CrHistory({ rows }: { rows: OpdCardVisit['crHistory'] }) {
  return (
    <>
      {/* absolute: ไม่ดันความสูงแถว — สูงเท่าคอลัมน์ข้างเคียง แล้วเลื่อนดูได้ */}
      <div className="relative min-h-[200px] flex-1">
        <div className="absolute inset-0 overflow-y-auto pr-1 [scrollbar-width:thin]">
          <table className="w-full border-collapse text-[12.5px]">
            <thead className="sticky top-0 bg-white">
              <tr className="text-[11px] text-slate-400 shadow-[inset_0_-1px_0_#e2e8f0]">
                <th className="pb-1 pl-1 text-left font-semibold">วันที่</th>
                <th className="pb-1 text-right font-semibold">Cr</th>
                <th className="pb-1 pr-1 text-right font-semibold">eGFR</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((x, i) => (
                <tr key={x.date} className={cn('border-b border-dashed border-slate-100', i === 0 && 'bg-slate-50')}>
                  <td className="whitespace-nowrap py-1 pl-1 text-slate-600">{short(x.date)}</td>
                  <td className="py-1 text-right">
                    <Val v={x.cr} f={flagOf('Cr', x.cr)} />
                  </td>
                  <td className="py-1 pr-1 text-right">
                    <Val v={x.egfr} f={flagOf('GFR CKD-EPI', x.egfr)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="mt-1.5 text-[11px] text-slate-400">ย้อนหลัง 6 เดือน · {rows.length} ครั้ง · ใหม่สุดอยู่บน</div>
    </>
  );
}

function RowClinical({ v, n, set }: Props) {
  const vs = v.vitals;
  const bsa = calc.bsa(vs.ht, vs.bw);
  return (
    <div className="grid grid-cols-[0.85fr_1.1fr_1.75fr_1.25fr_1.1fr] border-t border-slate-200">
      <Col>
        <SecHead small icon={HeartPulse} tile="bg-blue-50 text-blue-600" title="Vital sign" />
        <LabLine k="BT" v={vs.bt} u="°C" />
        <LabLine k="PR" v={vs.pr} u="bpm" />
        <LabLine k="BP" v={vs.bp} u="mmHg" />
        <LabLine k="RR" v={vs.rr} u="/min" />
        <LabLine k="HT" v={vs.ht} u="cm" />
        <LabLine k="BW" v={vs.bw} u="kg" />
        <LabLine k="BMI" v={calc.fx(calc.bmi(vs.ht, vs.bw))} u="kg/m²" />
        <LabLine k="BSA" v={calc.fx(bsa, 2)} u="m²" />
      </Col>
      <Col className="flex flex-col">
        <SecHead small icon={FlaskConical} tile="bg-emerald-50 text-emerald-700" title="Cr, eGFR" />
        <CrHistory rows={v.crHistory} />
      </Col>
      <Col>
        <SecHead small icon={Pencil} tile="bg-amber-50 text-amber-700" title="Clinical note" />
        <Area value={n?.clinical ?? ''} onChange={set ? (s) => set({ clinical: s }) : undefined} rows={8} placeholder="แพทย์พิมพ์ clinical note" />
      </Col>
      <Col>
        <SecHead small icon={Stethoscope} tile="bg-violet-50 text-violet-700" title="Physical examination" />
        <LabLine k="Edema" v={v.pe.edema} />
        <LabLine k="Tremor" v={v.pe.tremor ? 'มี' : 'ไม่มี'} />
        <LabLine k="Oral ulcer" v={v.pe.oralUlcer ? 'มี' : 'ไม่มี'} />
        <div className="whitespace-pre-wrap pt-1.5 text-[12.5px] leading-6 text-slate-900">{v.pe.text.split(' · ').join('\n') || <Dash />}</div>
      </Col>
      <Col>
        <SecHead small icon={Pill} tile="bg-pink-50 text-pink-700" title="Pharmacist/Dietician" />
        <div className="whitespace-pre-wrap text-[12.5px] leading-6 text-slate-900">{v.pharm || <Dash />}</div>
      </Col>
    </div>
  );
}

// ---------- แถว 4: ระดับยา | CBC | ไต | Chemistry | ปัสสาวะ | Other Lab ----------
/** ระดับยา: แถวเดียวกับแล็บอื่น · นอกเป้า = สีแดง/ส้ม */
function drugFlag(val: string, target?: [number, number]): 'H' | 'L' | null {
  const x = parseFloat(val);
  if (!target || !Number.isFinite(x)) return null;
  return x < target[0] ? 'L' : x > target[1] ? 'H' : null;
}
function DrugLine({ k, v, target }: { k: string; v: string; target?: [number, number] }) {
  return (
    <div className="flex items-baseline gap-1.5 border-b border-dashed border-slate-100 py-[3px] text-[12.5px] last:border-b-0">
      <span className="whitespace-nowrap text-slate-500">{k}</span>
      {target && <span className="whitespace-nowrap text-[10.5px] text-slate-400">เป้า {target[0]}–{target[1]}</span>}
      <span className="ml-auto whitespace-nowrap text-right">
        <Val v={v} f={drugFlag(v, target)} />
      </span>
      <span className="w-[46px] shrink-0 whitespace-nowrap text-[10.5px] text-slate-400">ng/mL</span>
    </div>
  );
}

function RowLab({ p, v }: Props) {
  const d = v.drug;
  const get = (r: OpdLabRow[], k: string) => r.find((x) => x[0] === k);
  const L = (r: OpdLabRow[], k: string, label: string = k, unit?: string) => {
    const x = get(r, k);
    return <LabLine key={k} k={label} flagKey={k} v={x?.[1]} u={unit ?? x?.[2]} date={x?.[3]} />;
  };
  const vs = v.vitals;
  const bsa = calc.bsa(vs.ht, vs.bw);
  const u = v.urine24;
  const cr = get(v.renal, 'Cr')?.[1] ?? '';
  const crcl = calc.crCl(u.totalCr, cr);
  const ureacl = calc.ureaCl(u.totalUrea, get(v.renal, 'BUN')?.[1] ?? '');
  const cvs = (['tac', 'csa', 'srl', 'evl'] as const).map((k) => [k, calc.cv(d.history[k])] as const).filter(([, c]) => c);
  const mau = calc.ratio(v.urine.uMalb, v.urine.uCr);
  const female = p.sex === 'female';
  return (
    <div className="grid grid-cols-[1fr_1.1fr_1.25fr_1.3fr_1.25fr_0.9fr] border-t border-slate-200">
      <Col>
        <SecHead small icon={Pill} tile="bg-indigo-50 text-indigo-600" title="ระดับยากดภูมิ" />
        <DrugLine k="TAC C0" v={d.tac} target={TARGET.tac} />
        <DrugLine k="CSA C0" v={d.csa} target={TARGET.csa} />
        <DrugLine k="CSA C2" v={d.csaC2} />
        <DrugLine k="SRL C0" v={d.srl} target={TARGET.srl} />
        <DrugLine k="EVL C0" v={d.evl} target={TARGET.evl} />
        <Group>เวลาเจาะ · AUC · %CV</Group>
        <LabLine k="Time" v={d.time ? `${d.time} น.` : ''} />
        <LabLine k="AUC" v={d.auc} />
        {cvs.length ? cvs.map(([k, c]) => <LabLine key={k} k={`%CV ${k.toUpperCase()}`} v={calc.fx(c!.cv)} />) : <LabLine k="%CV" />}
      </Col>
      <Col>
        <SecHead small icon={Droplet} tile="bg-red-50 text-red-600" title="CBC · Iron · Coag" />
        {L(v.heme, 'Hb', 'Hb', 'g/dL')}
        {L(v.heme, 'Hct', 'Hct', '%')}
        {L(v.heme, 'MCV', 'MCV', 'fl')}
        {L(v.heme, 'RDW', 'RDW', '%')}
        {L(v.heme, 'WBC', 'WBC', '10³/uL')}
        {L(v.heme, 'PMNs', 'PMNs', '%')}
        {L(v.heme, 'ANC', 'ANC', '10³/uL')}
        {L(v.heme, 'Lymph', 'Lymph', '%')}
        {L(v.heme, 'Mono', 'Mono', '%')}
        {L(v.heme, 'Eo', 'Eo', '%')}
        {L(v.heme, 'Plt', 'Plt', '/uL')}
        {L(v.heme, 'Ferritin', 'Ferritin', 'ng/ml')}
        {L(v.heme, 'TSAT', 'TSAT', '%')}
        {L(v.heme, 'TIBC', 'TIBC', 'ug/dL')}
        {L(v.heme, 'PT/INR', 'PT/INR', 'sec')}
        {L(v.heme, 'PTT', 'PTT', 'sec')}
        {L(v.heme, 'Reticulocyte', 'Retic', '10⁶/uL')}
      </Col>
      <Col>
        <SecHead small icon={FlaskConical} tile="bg-emerald-50 text-emerald-700" title="ไต · เกลือแร่" />
        {L(v.renal, 'BUN', 'BUN', 'mg/dL')}
        {L(v.renal, 'Cr', 'Cr', 'mg/dL')}
        {L(v.renal, 'GFR MDRD-Thai', 'GFR MDRD-Thai', '')}
        {L(v.renal, 'GFR MDRD', 'GFR MDRD', '')}
        {L(v.renal, 'GFR CKD-EPI', 'GFR CKD-EPI', '')}
        {L(v.renal, 'Cystatin C', 'Cystatin C', 'mg/dL')}
        {L(v.renal, 'GFR CKD-EPI Cys', 'GFR CKD-EPI Cys', '')}
        <LabLine k="GFR Cr-Cys" v={calc.fx(calc.egfrCrCys(cr, get(v.renal, 'Cystatin C')?.[1] ?? '', p.age, female), 0)} />
        {L(v.renal, 'Na', 'Na', 'mEq/L')}
        {L(v.renal, 'K', 'K', 'mEq/L')}
        {L(v.renal, 'Cl', 'Cl', 'mEq/L')}
        {L(v.renal, 'HCO3⁻', 'HCO₃⁻', 'mEq/L')}
        {L(v.renal, 'Ca', 'Ca', 'mg/dL')}
        {L(v.renal, 'PO4⁻', 'PO₄⁻', 'mg/dL')}
        {L(v.renal, 'Mg', 'Mg', 'mg/dL')}
        {L(v.renal, 'Uric', 'Uric', 'mg/dL')}
      </Col>
      <Col>
        <SecHead small icon={TestTubes} tile="bg-orange-50 text-orange-700" title="Chemistry · Lipid · LFT" />
        {L(v.chem, 'FBS', 'FBS', 'mg/dL')}
        {L(v.chem, 'HbA1C', 'HbA1C', '%')}
        {L(v.chem, 'Chol', 'Chol', 'mg/dL')}
        {L(v.chem, 'TG', 'TG', 'mg/dL')}
        {L(v.chem, 'HDL', 'HDL', 'mg/dL')}
        {L(v.chem, 'LDL', 'LDL', 'mg/dL')}
        {L(v.chem, 'TP', 'TP', 'g/dL')}
        {L(v.chem, 'Alb', 'Alb', 'g/dL')}
        {L(v.chem, 'Glob', 'Glob', 'g/dL')}
        {L(v.chem, 'TB/DB', 'TB/DB', 'mg/dL')}
        {L(v.chem, 'AST/ALT', 'AST/ALT', 'u/L')}
        {L(v.chem, 'ALP', 'ALP', 'u/L')}
        {L(v.chem, 'CPK', 'CPK', 'u/L')}
        <Group>ตรวจเป็นรอบ (แสดงวันที่ตรวจ)</Group>
        {L(v.chem, 'iPTH', 'iPTH', 'pg/mL')}
        {L(v.chem, '25-OH vitD', '25-OH vitD', 'ng/mL')}
        {L(v.chem, 'CMV VL', 'CMV VL', 'IU/mL')}
        {L(v.chem, 'BK VL', 'BK VL', 'IU/mL')}
      </Col>
      <Col>
        <SecHead small icon={Droplet} tile="bg-yellow-50 text-yellow-700" title="ปัสสาวะ" />
        <Group first>24 HR URINE</Group>
        <LabLine k="Volume" v={u.volume} u="mL" />
        <LabLine k="Total Cr" v={u.totalCr} u="g" />
        <LabLine k="Total urea" v={u.totalUrea} u="g" />
        <LabLine k="Total protein" v={u.totalProtein} u="mg" />
        <LabLine k="DPI" v={calc.fx(calc.dpi(vs.bw, u.totalUrea), 2)} />
        <LabLine k="CrCl" v={calc.fx(crcl)} u="ml/min" />
        <LabLine k="UreaCl" v={calc.fx(ureacl)} u="ml/min" />
        <LabLine k="mGFR" v={calc.fx(calc.mGfr(crcl, ureacl, bsa))} u="/1.73m²" />
        <LabLine k="Urine Na" v={u.urineNa} u="mmol" />
        <Group>UA</Group>
        <LabLine k="sp.gr / pH" v={v.urine.spgr || v.urine.ph ? `${v.urine.spgr || '—'} / ${v.urine.ph || '—'}` : ''} />
        <LabLine k="protein" v={v.urine.protein} />
        <LabLine k="sugar" v={v.urine.sugar} />
        <LabLine k="WBC/Leu" v={v.urine.wbc} />
        <LabLine k="RBC/Blood" v={v.urine.rbc} />
        <LabLine k="UPCI" v={calc.fx(calc.ratio(v.urine.uProt, v.urine.uCr), 2)} u="g/gCr" />
        <LabLine k="MAU/Cr" v={calc.fx(mau === null ? null : mau * 100)} u="mg/gCr" />
      </Col>
      <Col>
        <SecHead small icon={ListChecks} tile="bg-slate-100 text-slate-600" title="Other Lab" />
        {v.otherLab.length ? (
          v.otherLab.map((x) => (
            <div key={x} className="border-b border-dashed border-slate-100 py-1 text-[12.5px] text-slate-900 last:border-b-0">
              {x}
            </div>
          ))
        ) : (
          <Dash />
        )}
      </Col>
    </div>
  );
}

// ---------- แถว 5: ยา | Other Med | Review medications · การรักษาเพิ่มเติม ----------
function MedLine({ k, v }: { k: string; v: string }) {
  return (
    <div className="grid grid-cols-[118px_1fr] items-baseline gap-1.5 border-b border-dashed border-slate-100 py-[3px] text-[12.5px]">
      <span className="truncate text-slate-500" title={k}>
        {k}
      </span>
      {v ? <span className="font-semibold text-slate-900">{v}</span> : <Dash />}
    </div>
  );
}
function Review({ rows }: { rows: OpdCardVisit['meds']['review'] }) {
  const groups = rows.reduce<{ key: string; date: string; clinic: string; drugs: string[] }[]>((acc, r) => {
    const key = `${r.date}|${r.clinic}`;
    const g = acc.find((x) => x.key === key);
    if (g) g.drugs.push(r.drug);
    else acc.push({ key, date: r.date, clinic: r.clinic, drugs: [r.drug] });
    return acc;
  }, []);
  if (!groups.length) return <div className="text-[12.5px] text-slate-400">ไม่มียาจากแพทย์ท่านอื่น</div>;
  return (
    // absolute: ไม่ดันความสูงแถว — สูงเท่าคอลัมน์ยาฝั่งซ้าย แล้วเลื่อนดูได้
    <div className="relative min-h-[180px] flex-1">
      <div className="absolute inset-0 overflow-y-auto pr-1.5 [scrollbar-width:thin]">
        {groups.map((g) => (
          <div key={g.key} className="mb-1.5">
            <div className="sticky top-0 flex items-baseline gap-1.5 border-b border-slate-200 bg-white py-1 text-[11.5px] text-slate-500">
              <b className="text-slate-900">{short(g.date)}</b>· {g.clinic}
            </div>
            {g.drugs.map((x) => (
              <div key={x} className="border-b border-dashed border-slate-100 py-[3px] pl-2 text-[12.5px] font-semibold text-slate-900 last:border-b-0">
                {x}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
function RowMeds({ v, n, set }: Props) {
  const m = v.meds;
  return (
    <div className="grid grid-cols-[2.1fr_1.15fr_1fr] border-t border-slate-200">
      <Col>
        <SecHead small icon={Pill} tile="bg-indigo-50 text-indigo-600" title="ยากดภูมิและยาประจำ" right={<span className="text-[11.5px] text-slate-400">สั่งยา {thaiDate(v.date)}</span>} />
        <div className="grid grid-cols-2 gap-x-6">
          <div>
            <Group first>ยากดภูมิ · ป้องกันการติดเชื้อ</Group>
            {m.immuno.map(([k, x]) => (
              <MedLine key={k} k={k} v={x} />
            ))}
          </div>
          <div>
            <Group first>ยาประจำ</Group>
            {m.support.map(([k, x]) => (
              <MedLine key={k} k={k} v={x} />
            ))}
          </div>
        </div>
        <div className="mt-3 border-t border-slate-200 pt-2.5">
          <div className="mb-1.5 text-[12.5px] font-bold text-slate-900">
            การรักษาเพิ่มเติม <span className="font-medium text-slate-400">(ไม่เกี่ยวกับการสั่งยา)</span>
          </div>
          <Area value={n?.extraTx ?? ''} onChange={set ? (s) => set({ extraTx: s }) : undefined} rows={2} placeholder="เช่น off senokot, lactulose" />
        </div>
      </Col>
      <Col>
        <SecHead small icon={Tablets} tile="bg-teal-50 text-teal-700" title="Other Med" right={m.other.length ? <span className="text-[11.5px] text-slate-400">{m.other.length} รายการ</span> : undefined} />
        {m.other.length ? (
          m.other.map((x) => (
            <div key={x} className="border-b border-dashed border-slate-100 py-1 text-[12.5px] font-semibold text-slate-900 last:border-b-0">
              {x}
            </div>
          ))
        ) : (
          <Dash />
        )}
      </Col>
      <Col className="flex flex-col">
        <SecHead small icon={History} tile="bg-pink-50 text-pink-700" title="Review medications" right={m.review.length ? <span className="text-[11.5px] text-slate-400">{m.review.length} รายการ</span> : undefined} />
        <div className="-mt-1 mb-1.5 text-[11.5px] text-slate-400">ยาจากแพทย์ท่านอื่น 3 เดือนก่อนหน้า</div>
        <Review rows={m.review} />
      </Col>
    </div>
  );
}

// ---------- ส่วนล่าง: Summary · นัดติดตาม · คำแนะนำ · Additional treatment | Last investigations ----------
const GRAFT: Exclude<Graft, ''>[] = ['Stable', 'Deteriorated', 'Improved graft function'];
/** เลื่อนลงให้เห็นรายการใหม่เมื่อเพิ่ม */
function useScrollOnAdd(n: number) {
  const box = useRef<HTMLDivElement>(null);
  const count = useRef(n);
  useEffect(() => {
    if (n > count.current) box.current?.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' });
    count.current = n;
  }, [n]);
  return box;
}
const AddBtn = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button type="button" onClick={onClick} className="mt-2 inline-flex items-center gap-1 text-[12.5px] font-semibold text-brand-indigo hover:underline">
    <Plus className="h-3.5 w-3.5" />
    {children}
  </button>
);
const DelBtn = ({ onClick }: { onClick: () => void }) => (
  <button type="button" aria-label="ลบรายการ" onClick={onClick} className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-red-600">
    <X className="h-3.5 w-3.5" />
  </button>
);
const Empty = ({ children }: { children: ReactNode }) => <div className="grid h-full place-items-center text-[12.5px] text-slate-400">{children}</div>;

/** Summary: เริ่มว่าง · กด + เพิ่มทีละรายการ (เลือกจากรายการตามแบบฟอร์ม หรือพิมพ์เอง) · สูงคงที่ เกินแล้วเลื่อนดู */
function SummarySec({ sm, setSm }: { sm: OpdSummary; setSm?: (s: OpdSummary) => void }) {
  const upItem = (i: number, patch: Partial<{ name: string; detail: string }>) => setSm?.({ ...sm, items: sm.items.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const box = useScrollOnAdd(sm.items.length);
  const used = sm.items.map((x) => x.name);
  return (
    <section className="px-4 pb-4 pt-3">
      <SecHead
        small
        icon={ClipboardList}
        tile="bg-indigo-50 text-indigo-600"
        title="Summary"
        extra={
          <span className="ml-3 flex flex-wrap gap-4">
            {GRAFT.map((g) => (
              <Tick key={g} round small on={sm.graft === g} onClick={setSm ? () => setSm({ ...sm, graft: sm.graft === g ? '' : g }) : undefined}>
                {g}
              </Tick>
            ))}
          </span>
        }
      />
      <datalist id="opd-dx">
        {SUMMARY_DX.filter((x) => !used.includes(x)).map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>
      {/* สูงคงที่ · เพิ่มรายการเกินแล้วเลื่อนดูได้ */}
      <div ref={box} className="h-[200px] overflow-y-auto pr-1.5 [scrollbar-width:thin]">
        {sm.items.length === 0 ? (
          <Empty>ยังไม่มีรายการวินิจฉัย</Empty>
        ) : (
          <div className="grid grid-cols-2 gap-x-6">
            {sm.items.map((x, i) => (
              <div key={i} className="grid grid-cols-[190px_1fr] items-center gap-2 border-b border-dashed border-slate-100 py-1">
                <Inp value={x.name} onChange={setSm ? (s) => upItem(i, { name: s }) : undefined} list="opd-dx" placeholder="เลือกหรือพิมพ์การวินิจฉัย" autoFocus={!x.name} />
                <span className="flex min-w-0 items-center gap-1">
                  <Inp value={x.detail} onChange={setSm ? (s) => upItem(i, { detail: s }) : undefined} placeholder="รายละเอียดเพิ่มเติม" />
                  {setSm && <DelBtn onClick={() => setSm({ ...sm, items: sm.items.filter((_, j) => j !== i) })} />}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
      {setSm && <AddBtn onClick={() => setSm({ ...sm, items: [...sm.items, { name: '', detail: '' }] })}>เพิ่มรายการวินิจฉัย</AddBtn>}
    </section>
  );
}

/** ความถี่แล็บ (แบบ A): ไอคอนเล็กข้างแล็บที่ติ๊ก → กดแล้วเลือก ทุกครั้ง / ปีละ 1–4 · ตั้งแล้วแสดงป้าย “ปีละ n” */
function FreqPick({ lab, value, onChange }: { lab: string; value: number; onChange?: (n: number) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  if (!onChange) return value ? <span className="shrink-0 rounded-full bg-blue-50 px-2 text-[11px] font-bold text-blue-700">ปีละ {value}</span> : null;
  return (
    <span ref={ref} className="relative shrink-0">
      {value ? (
        <button type="button" onClick={() => setOpen(!open)} className="rounded-full bg-blue-50 px-2 text-[11px] font-bold text-blue-700 hover:bg-blue-100">
          ปีละ {value}
        </button>
      ) : (
        <button type="button" aria-label={`ตั้งความถี่ ${lab}`} title="ตั้งความถี่" onClick={() => setOpen(!open)} className={cn('grid h-5 w-5 place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-blue-600', open && 'bg-blue-50 text-blue-600')}>
          <CalendarClock className="h-3.5 w-3.5" />
        </button>
      )}
      {open && (
        <span className="absolute left-0 top-6 z-20 block rounded-[10px] border border-slate-200 bg-white p-2 shadow-lg">
          <span className="mb-1 block whitespace-nowrap text-[11px] text-slate-500">ความถี่ {lab}</span>
          <span className="flex overflow-hidden rounded-lg border border-slate-200">
            {[0, 1, 2, 3, 4].map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  onChange(k);
                  setOpen(false);
                }}
                className={cn('whitespace-nowrap border-l border-slate-200 px-2.5 py-1 text-[12px] first:border-l-0', value === k ? 'bg-blue-600 font-bold text-white' : 'text-slate-600 hover:bg-slate-50')}
              >
                {k ? `ปีละ ${k}` : 'ทุกครั้ง'}
              </button>
            ))}
          </span>
        </span>
      )}
    </span>
  );
}

function ApptSec({ n, set }: { n: OpdNote | null; set?: (p: Partial<OpdNote>) => void }) {
  const a = n?.appt;
  const up = a && set ? (patch: Partial<OpdNote['appt']>) => set({ appt: { ...a, ...patch } }) : undefined;
  const tog = (arr: string[], x: string) => (arr.includes(x) ? arr.filter((y) => y !== x) : [...arr, x]);
  const customTime = !!a && a.drugTime !== '07:00' && a.drugTime !== '08:00';
  /** เปลี่ยนชื่อ Lab แล้วย้ายความถี่ตามไป */
  const renameLab = (i: number, name: string) => {
    if (!a || !up) return;
    const old = a.labs[i];
    const yearly = { ...a.yearly };
    if (old in yearly) {
      yearly[name] = yearly[old];
      delete yearly[old];
    }
    up({ labs: a.labs.map((x, j) => (j === i ? name : x)), yearly });
  };
  const removeLab = (i: number) => {
    if (!a || !up) return;
    const yearly = { ...a.yearly };
    delete yearly[a.labs[i]];
    up({ labs: a.labs.filter((_, j) => j !== i), yearly });
  };
  return (
    <section className="border-t border-slate-200 px-4 pb-4 pt-3">
      <SecHead
        small
        icon={CalendarDays}
        tile="bg-emerald-50 text-emerald-700"
        title="นัดติดตามอาการ"
        right={
          <span className="flex items-center gap-2 text-[12.5px] text-slate-500">
            วันที่นัด
            {up ? (
              <input type="date" value={a?.date ?? ''} onChange={(e) => up({ date: e.target.value })} className="h-7 rounded-lg border border-slate-300 px-2 text-[12.5px] font-semibold text-slate-900 outline-none focus:border-blue-500" />
            ) : (
              <span className="font-semibold text-slate-900">{a?.date ? thaiDate(a.date) : '—'}</span>
            )}
          </span>
        }
      />
      <datalist id="opd-appt-lab">
        {APPT_LABS.filter((x) => !a?.labs.includes(x)).map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>
      {/* Lab ที่นัด: เพิ่มทีละรายการ (เลือกจากรายการตามแบบฟอร์ม หรือพิมพ์เอง) · ความถี่ต่อท้าย */}
      {a && a.labs.length ? (
        <div className="grid grid-cols-2 gap-x-6">
          {a.labs.map((l, i) => (
            <div key={i} className="flex items-center gap-2 border-b border-dashed border-slate-100 py-1">
              <Inp value={l} onChange={up ? (s) => renameLab(i, s) : undefined} list="opd-appt-lab" placeholder="เลือกหรือพิมพ์ Lab" autoFocus={!l} />
              {l && <FreqPick lab={l} value={a.yearly[l] ?? 0} onChange={up ? (k) => up({ yearly: { ...a.yearly, [l]: k } }) : undefined} />}
              {up && <DelBtn onClick={() => removeLab(i)} />}
            </div>
          ))}
        </div>
      ) : (
        <div className="py-2 text-[12.5px] text-slate-400">ยังไม่มี Lab ที่นัด</div>
      )}
      {up && <AddBtn onClick={() => up({ labs: [...(a?.labs ?? []), ''] })}>เพิ่ม Lab</AddBtn>}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-slate-100 pt-2.5">
        <span className="text-[12.5px] text-slate-500">Drug level at</span>
        <Tick round small on={a?.drugTime === '07:00'} onClick={up ? () => up({ drugTime: '07:00' }) : undefined}>
          07:00
        </Tick>
        <Tick round small on={a?.drugTime === '08:00'} onClick={up ? () => up({ drugTime: '08:00' }) : undefined}>
          08:00
        </Tick>
        <Tick round small on={customTime} onClick={up && !customTime ? () => up({ drugTime: '09:00' }) : undefined}>
          เวลาอื่น
        </Tick>
        {customTime && a && (up ? <input type="time" value={a.drugTime} onChange={(e) => up({ drugTime: e.target.value || '08:00' })} className="h-7 rounded-lg border border-slate-300 px-2 text-[12.5px] font-semibold outline-none focus:border-blue-500" /> : <b className="text-[12.5px]">{a.drugTime} น.</b>)}
        <span className="mx-1 h-4 w-px bg-slate-200" />
        {APPT_DRUGS.map((x) => (
          <Tick key={x} small on={!!a?.drugs.includes(x)} onClick={up && a ? () => up({ drugs: tog(a.drugs, x) }) : undefined}>
            {x}
          </Tick>
        ))}
      </div>
    </section>
  );
}

function AdviceSec({ n, set }: { n: OpdNote | null; set?: (p: Partial<OpdNote>) => void }) {
  const ad = n?.advice;
  const up = ad && set ? (patch: Partial<OpdNote['advice']>) => set({ advice: { ...ad, ...patch } }) : undefined;
  return (
    <section className="border-t border-slate-200 px-4 pb-4 pt-3">
      <SecHead small icon={MessageCircle} tile="bg-amber-50 text-amber-700" title="คำแนะนำหลังการตรวจรักษา" />
      <div className="grid grid-cols-4 gap-x-3 gap-y-1">
        {ADVICE.map((x) => (
          <Tick key={x} small on={!!ad?.items.includes(x)} onClick={up && ad ? () => up({ items: ad.items.includes(x) ? ad.items.filter((y) => y !== x) : [...ad.items, x] }) : undefined}>
            <span className="whitespace-normal">{x}</span>
          </Tick>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <span className="shrink-0 text-[12.5px] text-slate-500">พยาบาลพิมพ์เพิ่ม</span>
        <Inp value={ad?.text ?? ''} onChange={up ? (s) => up({ text: s }) : undefined} placeholder="คำแนะนำเพิ่มเติม" />
      </div>
      <div className="mt-2 flex items-center justify-end gap-2 text-[12.5px] text-slate-500">
        ลงชื่อพยาบาล/เจ้าหน้าที่
        <Inp value={ad?.nurse ?? ''} onChange={up ? (s) => up({ nurse: s }) : undefined} w={210} placeholder="ชื่อ สกุล" />
      </div>
    </section>
  );
}

function AdditionalSec({ v, n, set }: Props) {
  return (
    <section className="border-t border-slate-200 px-4 pb-4 pt-3">
      <SecHead small icon={FileText} tile="bg-violet-50 text-violet-700" title="Additional treatment" />
      <Area value={n?.additional ?? ''} onChange={set ? (s) => set({ additional: s }) : undefined} rows={3} placeholder="แพทย์พิมพ์ต่อจาก clinical note" />
      <div className="mt-2 flex items-center justify-end gap-2 text-[12.5px] text-slate-500">
        Physician <b className="text-[13px] text-slate-900">{v.physician || '—'}</b> M.D.
        <span className="ml-3">ว.</span> <b className="text-[13px] text-slate-900">{v.license || '—'}</b>
      </div>
    </section>
  );
}

function Inv({ title, date, children }: { title: string; date?: string; children?: ReactNode }) {
  return (
    <div className="border-b border-dashed border-slate-200 py-2 last:border-b-0">
      <div className="flex items-baseline gap-2 text-[12.5px] font-bold text-slate-900">
        {title}
        {date && <span className="ml-auto whitespace-nowrap rounded-md bg-slate-100 px-1.5 text-[11px] font-medium text-slate-500">{short(date)}</span>}
      </div>
      <div className="mt-0.5 text-[12.5px] leading-6 text-slate-700">{children || <span className="text-slate-300">ยังไม่มีผลตรวจ</span>}</div>
    </div>
  );
}

// ---------- รวม ----------
interface Props {
  p: PersonRef;
  v: OpdCardVisit;
  n: OpdNote | null;
  set?: (p: Partial<OpdNote>) => void;
}
export function OpdCardScreenBody({ p, v, n, set, sm, setSm }: Props & { sm: OpdSummary; setSm?: (s: OpdSummary) => void }) {
  const ls = v.last;
  return (
    <div className="overflow-hidden rounded-[14px] border border-slate-200 bg-white [&>*:first-child]:border-t-0">
      <RowClinical p={p} v={v} n={n} set={set} />
      <RowLab p={p} v={v} n={n} />
      <RowMeds p={p} v={v} n={n} set={set} />
      <div className="grid grid-cols-[1fr_330px] border-t border-slate-200">
        <div className="min-w-0">
          <SummarySec sm={sm} setSm={setSm} />
          <ApptSec n={n} set={set} />
          <AdviceSec n={n} set={set} />
          <AdditionalSec p={p} v={v} n={n} set={set} />
        </div>
        <div className="border-l border-slate-200 px-4 pb-4 pt-3">
          <SecHead small icon={Microscope} tile="bg-pink-50 text-pink-700" title="Last investigations" />
          <Inv title="Kidney biopsy" date={ls.biopsy.date}>
            {ls.biopsy.result}
          </Inv>
          <Inv title="USG abdomen / KUB / Doppler renal a." date={ls.usg.date}>
            {[ls.usg.type, ls.usg.result].filter(Boolean).join(' · ')}
          </Inv>
          <Inv title="CT abdomen / CT KUB / MRA renal a." date={ls.ct.date}>
            {[ls.ct.type, ls.ct.result].filter(Boolean).join(' · ')}
          </Inv>
          <Inv title="DSA/PRA">{ls.dsa}</Inv>
        </div>
      </div>
    </div>
  );
}
