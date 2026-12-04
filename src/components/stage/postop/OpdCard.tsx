import { useEffect, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Activity, Calculator, ClipboardList, FlaskConical, HeartPulse, Info, MessageCircle, Pencil, Pill, Stethoscope, Syringe, UserRound } from 'lucide-react';
import type { PersonRef } from '@/types';
import { imedApi, type OpdCardDto, type OpdCardVisit, type OpdLabRow } from '@/services/api/imedApi';
import { ADVICE, APPT_DRUGS, APPT_LABS, opdNoteApi, type OpdNote } from '@/services/api/opdNoteApi';
import { FormShell } from '@/components/forms/FormShell';
import { ImedLoading } from '@/components/ui/ImedLoading';
import { Checkbox, Select, TextInput, Textarea } from '@/components/ui/Form';
import { OpdCardPaper } from '@/components/paper/OpdCardPaper';
import { useAsync } from '@/hooks/useAsync';
import { cn, thaiDate } from '@/lib/format';
import * as calc from '@/lib/opdCalc';
import { Chip, ImedNotice, VCard, type ChipTone } from './opdBits';

/**
 * 1 ติดตาม OPD · OPD card KT (ผู้รับ)
 * เรียงหัวข้อตามแบบฟอร์ม “OPD card Kidney Transplantation (Nephro)”
 *  ประวัติ → Nurse note → ข้อมูลการปลูกถ่ายไต → Vital sign · Cr/eGFR ย้อนหลัง · Clinical note · PE · Pharmacist/Dietician
 *  → Lab (ระดับยา · Hematology · Chemistry · LFT/Lipid · 24 hr urine · Other) → ยา → Summary · Last investigations
 *  → นัดติดตามอาการ → คำแนะนำหลังการตรวจรักษา → Additional treatment
 * ข้อมูลส่วนใหญ่ดึงจาก iMed (ดูอย่างเดียว) · ช่องที่มีป้าย “กรอกในระบบ” แพทย์/พยาบาลพิมพ์ในระบบ KT
 */

// ---------- ชิ้นส่วนเล็ก ----------
const Typed = () => (
  <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber-800">
    <Pencil className="h-3 w-3" /> กรอกในระบบ
  </span>
);
const CalcTag = ({ f }: { f: string }) => (
  <span title={f} className="inline-flex cursor-help items-center gap-0.5 rounded bg-violet-100 px-1 py-px text-[9.5px] font-bold text-violet-700">
    <Calculator className="h-2.5 w-2.5" /> คำนวณ
  </span>
);
/** หัวกลุ่มย่อยในการ์ด */
const Sub = ({ children, right }: { children: ReactNode; right?: ReactNode }) => (
  <div className="flex items-center gap-2 border-b border-slate-200 pb-1.5">
    <span className="text-[12.5px] font-bold text-slate-800">{children}</span>
    <span className="flex-1" />
    {right}
  </div>
);
/** แถว ป้าย · ค่า · หน่วย */
function Val({ k, v, u, calc: f, date, warn }: { k: ReactNode; v?: string; u?: string; calc?: string; date?: string; warn?: boolean }) {
  return (
    <div className="flex min-h-[26px] items-baseline gap-2 border-b border-dashed border-slate-100 py-[3px] last:border-b-0">
      <span className="flex min-w-0 flex-1 items-center gap-1 text-[12.5px] text-slate-600">
        {k} {f && <CalcTag f={f} />}
      </span>
      <span className={cn('text-right text-[13px] font-semibold tabular-nums', !v ? 'text-slate-300' : warn ? 'text-orange-600' : f ? 'text-violet-800' : 'text-slate-900')}>{v || '—'}</span>
      <span className="w-[54px] shrink-0 text-[10.5px] text-slate-400">
        {u}
        {date && v && <span className="block leading-tight text-slate-400">{thaiDate(date).slice(0, -5)}</span>}
      </span>
    </div>
  );
}
const rows = (r: OpdLabRow[]) => r.map(([k, v, u, d]) => <Val key={k} k={k} v={v} u={u} date={d} />);
/** ข้อมูลประวัติ (ป้าย + ค่า + สีสถานะ) */
function Fact({ k, v, tone = 'slate', wide }: { k: string; v: ReactNode; tone?: ChipTone; wide?: boolean }) {
  return (
    <div className={cn('flex flex-col gap-1 rounded-xl border border-slate-200 px-3 py-2', wide && 'sm:col-span-2')}>
      <span className="text-[11px] font-medium text-slate-500">{k}</span>
      <span>
        <Chip tone={tone} className="!whitespace-normal !rounded-lg !text-[12.5px]">
          {v}
        </Chip>
      </span>
    </div>
  );
}
/** ปุ่มเลือกแบบชิป (ติ๊กได้หลายข้อ) */
function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12.5px] transition-colors', on ? 'border-primary bg-primary-soft font-semibold text-blue-800' : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400')}
    >
      <span className={cn('grid h-3.5 w-3.5 place-items-center rounded-[4px] border-[1.5px] text-[9px] leading-none', on ? 'border-primary bg-primary text-white' : 'border-slate-400')}>{on ? '✓' : ''}</span>
      {children}
    </button>
  );
}

// ---------- หน้า OPD card ----------
export function OpdCard({ person }: { person: PersonRef }) {
  const { data } = useAsync<OpdCardDto>(() => imedApi.opdCard(person), [person.id]);
  const [idx, setIdx] = useState(0);
  const [all, setAll] = useState(false);
  const v = data?.visits[idx];
  const { data: loaded } = useAsync<OpdNote | null>(() => (v ? opdNoteApi.get(person.id, v.vn, idx === 0) : Promise.resolve(null)), [v?.vn]);
  const [note, setNote] = useState<OpdNote | null>(null);
  useEffect(() => setNote(loaded ?? null), [loaded]);

  if (!data) return <ImedLoading what="OPD card KT" api="GetListVisitHD · GetVitalSignHD · GetLabHDResult · GetDrugHD" />;
  if (!v) return <ImedNotice text="ยังไม่มีข้อมูลการตรวจ OPD ใน iMed" />;
  const shown = all ? data.visits : data.visits.slice(0, 4);
  const n = note && note.vn === v.vn ? note : null;
  const set = (patch: Partial<OpdNote>) => setNote((x) => (x ? { ...x, ...patch } : x));

  return (
    <FormShell
      title="OPD card KT"
      desc="1 ติดตาม OPD · ข้อมูลจาก iMed + ช่องที่แพทย์/พยาบาลกรอกในระบบ"
      icon={Activity}
      gradient={['#3b82f6', '#2563eb']}
      patient={person}
      dateLabel={`วันที่ตรวจ · VN ${v.vn}`}
      date={v.date}
      fileName={`KT-opd-card-${person.hn}-${v.date}`}
      notice={<ImedNotice updatedAt={data.updatedAt} text="ข้อมูลส่วนใหญ่ดึงจาก iMed อัตโนมัติ (ดูอย่างเดียว) · ช่องที่มีป้าย “กรอกในระบบ” แพทย์/พยาบาลพิมพ์ในหน้านี้แล้วกดบันทึก" />}
      preview={<OpdCardPaper p={person} v={v} note={n} />}
      savedInfo={n?.savedAt ? `บันทึกล่าสุด ${thaiDate(n.savedAt)} ${n.savedAt.slice(11, 16)} น. · ${n.savedBy}` : undefined}
      onSave={async () => {
        if (n) setNote(await opdNoteApi.save(person.id, n));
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

      <motion.div key={v.vn} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-4">
        <History v={v} female={person.sex === 'female'} />
        <KtInfo v={v} />
        <Clinic v={v} n={n} set={set} />
        <Labs v={v} person={person} />
        <Meds v={v} n={n} set={set} />
        <Summary v={v} />
        {n ? (
          <>
            <Appt n={n} set={set} />
            <Advice n={n} set={set} />
            <Additional v={v} n={n} set={set} />
          </>
        ) : (
          <VCard>
            <p className="py-6 text-center text-[13px] text-slate-400">กำลังโหลดส่วนที่กรอกในระบบ…</p>
          </VCard>
        )}
      </motion.div>
    </FormShell>
  );
}

// ---------- 1 ประวัติ + Nurse note ----------
function History({ v, female }: { v: OpdCardVisit; female: boolean }) {
  const h = v.hx;
  return (
    <VCard icon={UserRound} tint="#e0f2fe" fg="#0369a1" title="ประวัติผู้ป่วย" src="iMed · ติ๊กแล้ว link มา">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2">
        <Fact k="แพ้ยา" v={h.allergy || 'ไม่แพ้'} tone={h.allergy ? 'red' : 'green'} />
        {female && <Fact k="ประจำเดือน" v={h.menses ? `${h.menses}${h.lmp ? ` · LMP ${h.lmp}` : ''}` : '—'} tone={h.menses === 'ผิดปกติ' ? 'orange' : 'slate'} />}
        <Fact k="สุรา" v={h.alcohol === null ? 'ไม่ดื่ม' : `ดื่ม ${h.alcohol}`} tone={h.alcohol === null ? 'green' : 'orange'} />
        <Fact k="บุหรี่" v={h.smoking === null ? 'ไม่สูบ' : `สูบ ${h.smoking}`} tone={h.smoking === null ? 'green' : 'orange'} />
        <Fact k="Social history" v={h.social || 'N/A'} />
        <Fact k="โรคประจำตัว" v={h.comorbid || '—'} />
        <Fact k="วัคซีน" v={h.vaccine || '—'} tone={h.vaccine === 'ครบ' ? 'green' : h.vaccine ? 'amber' : 'slate'} />
        <Fact k="วัคซีนป้องกันโควิด" v={h.covid.doses ? `${h.covid.doses} เข็ม · เข็มสุดท้าย ${h.covid.last}` : 'ไม่ได้รับ'} tone={h.covid.doses ? 'blue' : 'amber'} />
        <Fact k="สิทธิการรักษา" v={h.coverage || '—'} tone="violet" />
      </div>
      <div className="grid gap-2 rounded-xl bg-pink-50/70 px-3 py-2.5 md:grid-cols-[auto_1fr]">
        <span className="text-[12px] font-bold text-pink-700">Nurse note</span>
        <div className="flex flex-col gap-1 text-[13px]">
          <p>
            <b className="text-slate-700">CC:</b> {v.nurse.cc || '—'}
          </p>
          <p>
            <b className="text-slate-700">PI:</b> {v.nurse.pi || '—'}
          </p>
        </div>
      </div>
    </VCard>
  );
}

// ---------- 2 ข้อมูลการปลูกถ่ายไต ----------
function KtInfo({ v }: { v: OpdCardVisit }) {
  const kt = v.kt;
  const tiles: [string, string, string, string][] = [
    ['Status', kt.deceased ? 'Deceased donor KT' : 'Living donor KT', kt.donorFrom ? `from ${kt.donorFrom}` : '', 'bg-cyan-50 text-cyan-700'],
    ['KT date', thaiDate(kt.ktDate), kt.hospital === 'NUH' ? 'NUH · รพ.ม.นเรศวร' : `other · ${kt.hospital}`, 'bg-sky-50 text-sky-700'],
    ['HLA MM A-B-DR-DQ', kt.hlaMm || '—', `CDC crossmatch · ${kt.xm || '—'}`, 'bg-violet-50 text-violet-700'],
    ['PRA / pre KT DSA', kt.pra || '—', kt.preDsa || '—', 'bg-rose-50 text-rose-700'],
    ['ABOi / Previous KT', kt.abo ? `ABOi · ${kt.abo}` : 'ไม่ใช่ ABOi', kt.prevKt ? 'เคยปลูกถ่ายไต' : 'ไม่เคยปลูกถ่ายไต', 'bg-amber-50 text-amber-700'],
    ['CMV IgG D/R', kt.cmv || '—', '', 'bg-emerald-50 text-emerald-700'],
  ];
  return (
    <VCard icon={Activity} tint="#cffafe" fg="#0e7490" title="ข้อมูลการปลูกถ่ายไต" src="ระบบ KT">
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {tiles.map(([k, val, s, cls]) => (
          <div key={k} className={cn('flex flex-col gap-0.5 rounded-xl px-3 py-2', cls.split(' ')[0])}>
            <span className={cn('text-[11px] font-semibold', cls.split(' ')[1])}>{k}</span>
            <span className="text-sm font-bold text-slate-900">{val}</span>
            {s && <span className="text-[11px] text-slate-500">{s}</span>}
          </div>
        ))}
      </div>
    </VCard>
  );
}

// ---------- 3 Vital sign · Cr/eGFR ย้อนหลัง · Clinical note · PE · Pharmacist ----------
function Clinic({ v, n, set }: { v: OpdCardVisit; n: OpdNote | null; set: (p: Partial<OpdNote>) => void }) {
  const vs = v.vitals;
  const bmi = calc.bmi(vs.ht, vs.bw);
  const bsa = calc.bsa(vs.ht, vs.bw);
  return (
    <VCard icon={HeartPulse} tint="#dcfce7" fg="#15803d" title="Vital sign · Clinical note · Physical examination" src={`iMed · OPD ${v.opd}`}>
      <div className="grid gap-4 lg:grid-cols-[190px_210px_1fr]">
        <div>
          <Sub>Vital sign</Sub>
          <Val k="BT" v={vs.bt} u="°C" />
          <Val k="PR" v={vs.pr} u="bpm" warn={Number(vs.pr) > 100} />
          <Val k="BP" v={vs.bp} u="mmHg" />
          <Val k="RR" v={vs.rr} u="/min" />
          <Val k="HT" v={vs.ht} u="cm" />
          <Val k="BW" v={vs.bw} u="kg" />
          <Val k="BMI" v={calc.fx(bmi)} u="kg/m²" calc="BMI = BW / (HT m)²" />
          <Val k="BSA" v={calc.fx(bsa, 2)} u="m²" calc="BSA (Mosteller) = √(HT cm × BW kg / 3600)" />
        </div>
        <div>
          <Sub right={<span className="text-[10.5px] text-slate-400">iMed · LIS</span>}>Lab Cr, eGFR ย้อนหลัง</Sub>
          <div className="mt-1 flex flex-col gap-1">
            {v.crHistory.slice(0, 6).map((h, i) => (
              <div key={h.date} className={cn('grid grid-cols-[1fr_auto_auto] items-baseline gap-2 rounded-lg px-2 py-1 text-[12.5px]', i === 0 ? 'bg-blue-50' : 'odd:bg-slate-50')}>
                <span className="text-slate-500">{thaiDate(h.date)}</span>
                <span className="font-semibold tabular-nums text-slate-900">Cr {h.cr}</span>
                <span className="w-[64px] text-right font-semibold tabular-nums text-blue-700">eGFR {h.egfr}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Sub right={<Typed />}>Clinical note · แพทย์พิมพ์</Sub>
          <Textarea className="!min-h-[178px] !text-[13px]" placeholder="แพทย์พิมพ์ clinical note…" value={n?.clinical ?? ''} disabled={!n} onChange={(e) => set({ clinical: e.target.value })} />
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <Sub>Physical examination</Sub>
          <Val k="Edema" v={v.pe.edema} />
          <div className="flex gap-2 py-1.5">
            <Chip tone={v.pe.tremor ? 'orange' : 'slate'}>{v.pe.tremor ? '✓' : '—'} Tremor</Chip>
            <Chip tone={v.pe.oralUlcer ? 'orange' : 'slate'}>{v.pe.oralUlcer ? '✓' : '—'} Oral ulcer</Chip>
          </div>
          <p className="text-[13px] text-slate-800">{v.pe.text || '—'}</p>
        </div>
        <div>
          <Sub>Pharmacist / Dietician note</Sub>
          <p className="pt-1.5 text-[13px] text-slate-800">{v.pharm || <span className="text-slate-300">—</span>}</p>
        </div>
      </div>
    </VCard>
  );
}

// ---------- 4 Lab ----------
function Labs({ v, person }: { v: OpdCardVisit; person: PersonRef }) {
  const d = v.drug;
  const get = (r: OpdLabRow[], k: string) => r.find((x) => x[0] === k)?.[1] ?? '';
  const cvs = (['tac', 'csa', 'srl', 'evl'] as const).map((k) => [k, calc.cv(d.history[k])] as const).filter(([, c]) => c);
  const bsa = calc.bsa(v.vitals.ht, v.vitals.bw);
  const u = v.urine24;
  const crcl = calc.crCl(u.totalCr, get(v.renal, 'Cr'));
  const ureacl = calc.ureaCl(u.totalUrea, get(v.renal, 'BUN'));
  const crcys = calc.egfrCrCys(get(v.renal, 'Cr'), get(v.renal, 'Cystatin C'), person.age, person.sex === 'female');
  const missing = [...v.heme, ...v.renal, ...v.chem].filter((r) => !r[1]).length;
  return (
    <VCard icon={FlaskConical} tint="#e0e7ff" fg="#4338ca" title="ผลตรวจทางห้องปฏิบัติการ" src="iMed · LIS" badge={missing > 0 ? <Chip>ไม่มีผลใน VN นี้ {missing} รายการ</Chip> : undefined}>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-x-5 gap-y-4">
        <div>
          <Sub right={<span className="text-[10.5px] text-slate-400">เจาะ {d.time} น.</span>}>ระดับยากดภูมิ (C0)</Sub>
          <Val k="TAC C0" v={d.tac} u="ng/mL" warn={!!d.tac && (Number(d.tac) < 8 || Number(d.tac) > 10)} />
          <Val k="CSA C0/C2" v={d.csa || d.csaC2 ? `${d.csa || '—'} / ${d.csaC2 || '—'}` : ''} u="ng/mL" />
          <Val k="SRL C0" v={d.srl} u="ng/mL" />
          <Val k="EVL C0" v={d.evl} u="ng/mL" />
          <Val k="Time" v={d.time ? `${d.time} น.` : ''} />
          <Val k="AUC" v={d.auc} />
          {cvs.length ? (
            cvs.map(([k, c]) => <Val key={k} k={`%CV ${k.toUpperCase()}`} v={`${calc.fx(c!.cv)} %`} u={`n=${c!.n}`} calc={`ระดับยา ${c!.n} ครั้งล่าสุด · mean ${calc.fx(c!.mean, 2)} · SD ${calc.fx(c!.sd, 2)} · %CV = SD×100/mean`} />)
          ) : (
            <Val k="%CV" calc="ระดับยา 10 ครั้งล่าสุด · %CV = SD×100/mean" />
          )}
        </div>
        <div>
          <Sub>Hematology</Sub>
          {rows(v.heme)}
        </div>
        <div>
          <Sub>Renal · Electrolyte</Sub>
          {rows(v.renal.slice(0, 7))}
          <Val k="GFR CKD-EPI Cr-Cys" v={calc.fx(crcys, 0)} u="mL/min" calc="CKD-EPI Creatinine-Cystatin (2021): 135 × min(Scr/κ,1)^α × max(Scr/κ,1)^-0.544 × min(Scys/0.8,1)^-0.323 × max(Scys/0.8,1)^-0.778 × 0.9961^Age × 0.963 [หญิง]" />
          {rows(v.renal.slice(7))}
        </div>
        <div>
          <Sub>Chemistry · Lipid · LFT</Sub>
          {rows(v.chem)}
        </div>
        <div>
          <Sub right={<span className="text-[10.5px] text-slate-400">Volume ใช้คู่กับ 3 ค่าล่าง</span>}>24 hr urine</Sub>
          <Val k="Volume" v={u.volume} u="mL" />
          <Val k="Total Cr" v={u.totalCr} u="g" />
          <Val k="Total urea" v={u.totalUrea} u="g" />
          <Val k="Total protein" v={u.totalProtein} u="mg" />
          <Val k="DPI" v={calc.fx(calc.dpi(v.vitals.bw, u.totalUrea), 2)} u="g/kg/d" calc="DPI = {[(0.031 × BW) + Total urea (g)] × 6.25} / BW" />
          <Val k="CrCl" v={calc.fx(crcl)} u="mL/min" calc="CrCl = [urine Cr (mg/dL) × Volume (mL)] / [serum Cr (mg/dL) × 1440]" />
          <Val k="UreaCl" v={calc.fx(ureacl)} u="mL/min" calc="UreaCl = [urine urea (mg/dL) × Volume (mL)] / [BUN (mg/dL) × 1440]" />
          <Val k="mGFR" v={calc.fx(calc.mGfr(crcl, ureacl, bsa))} u="mL/min/1.73m²" calc="mGFR = [(CrCl + UreaCl) × 1.73 / BSA] / 2" />
          <Val k="Urine Na" v={u.urineNa} u="mmol" />
        </div>
        <div className="flex flex-col gap-4">
          <div>
            <Sub>Urine</Sub>
            <Val k="UA sp.gr / pH" v={`${v.urine.spgr} / ${v.urine.ph}`} />
            <Val k="protein / sugar" v={`${v.urine.protein} / ${v.urine.sugar}`} />
            <Val k="WBC/Leu" v={v.urine.wbc} />
            <Val k="RBC/Blood" v={v.urine.rbc} />
            <Val k="UPCI" v={calc.fx(calc.ratio(v.urine.uProt, v.urine.uCr), 2)} u="g/g" calc="UPCI = urine protein ÷ urine creatinine" />
            <Val k="MAU/Cr" v={calc.fx(calc.ratio(v.urine.uMalb, v.urine.uCr) === null ? null : (calc.ratio(v.urine.uMalb, v.urine.uCr) as number) * 100, 1)} u="mg/g" calc="MAU/Cr = urine microalbumin (mg/L) ÷ urine creatinine (mg/dL) × 100" />
          </div>
          <div>
            <Sub>Other Lab</Sub>
            {v.otherLab.length ? v.otherLab.map((t) => <p key={t} className="py-1 text-[13px] text-slate-800">{t}</p>) : <p className="py-1 text-[13px] text-slate-300">—</p>}
          </div>
        </div>
      </div>
      <p className="flex items-center gap-1.5 text-[11.5px] text-slate-500">
        <Info className="h-3.5 w-3.5" /> ค่าที่มีป้าย <CalcTag f="" /> ระบบคำนวณจากผล Lab · ชี้ที่ป้ายเพื่อดูสูตร · ค่านอกเป้า/นอกเกณฑ์แสดงสีส้ม
      </p>
    </VCard>
  );
}

// ---------- 5 ยา ----------
function Meds({ v, n, set }: { v: OpdCardVisit; n: OpdNote | null; set: (p: Partial<OpdNote>) => void }) {
  const m = v.meds;
  const med = ([k, d]: [string, string]) => <Val key={k} k={k} v={d} />;
  return (
    <VCard icon={Pill} tint="#ede9fe" fg="#6d28d9" title="ยาที่ใช้ปัจจุบัน" src="iMed · ใบสั่งยา">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-x-5 gap-y-4">
        <div>
          <Sub>ยากดภูมิ · ยาป้องกันการติดเชื้อ</Sub>
          {m.immuno.map(med)}
        </div>
        <div>
          <Sub>ยาอื่นตามแบบฟอร์ม</Sub>
          {m.support.map(med)}
        </div>
        <div>
          <Sub>Other Med</Sub>
          {m.other.length ? m.other.map((t) => <p key={t} className="border-b border-dashed border-slate-100 py-1 text-[13px] text-slate-800">{t}</p>) : <p className="py-1 text-[13px] text-slate-300">—</p>}
        </div>
        <div>
          <Sub>Review medications</Sub>
          <p className="pb-1 pt-1 text-[11px] text-slate-500">ยาจากแพทย์ท่านอื่น 3 เดือนก่อนหน้า</p>
          {m.review.length ? (
            m.review.map((r) => (
              <div key={r.drug} className="mb-1 rounded-lg bg-violet-50/70 px-2 py-1">
                <p className="text-[12.5px] font-semibold text-violet-900">{r.drug}</p>
                <p className="text-[11px] text-slate-500">{r.by}</p>
              </div>
            ))
          ) : (
            <p className="text-[13px] text-slate-300">—</p>
          )}
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Sub right={<Typed />}>การรักษาเพิ่มเติม (ไม่เกี่ยวกับการสั่งยา)</Sub>
        <Textarea className="!min-h-[64px] !text-[13px]" placeholder="เช่น นัดทำแผล, ส่งปรึกษา, หัตถการ…" value={n?.extraTx ?? ''} disabled={!n} onChange={(e) => set({ extraTx: e.target.value })} />
      </div>
    </VCard>
  );
}

// ---------- 6 Summary · Last investigations ----------
function Summary({ v }: { v: OpdCardVisit }) {
  const s = v.summary;
  const l = v.last;
  const inv: [string, string, string][] = [
    ['Kidney Biopsy', l.biopsy.date, l.biopsy.result],
    [l.usg.type || 'USG abdomen / KUB / doppler renal a.', l.usg.date, l.usg.result],
    [l.ct.type || 'CT abdomen / CT KUB / MRA renal a.', l.ct.date, l.ct.result],
  ];
  return (
    <VCard icon={ClipboardList} tint="#ffe4e6" fg="#be123c" title="Summary · Last investigations" src="iMed · บันทึกแพทย์">
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <div className="flex flex-wrap items-center gap-2 pb-2">
            <span className="text-[12.5px] font-bold text-slate-800">Graft function</span>
            {(['Stable', 'Deteriorated', 'Improved graft function'] as const).map((g) => (
              <Chip key={g} tone={s.graft === g ? (g === 'Deteriorated' ? 'orange' : 'green') : 'slate'} className={s.graft === g ? '' : 'opacity-50'}>
                {s.graft === g ? '✓ ' : ''}
                {g}
              </Chip>
            ))}
            <span className="font-mono text-[10.5px] text-slate-400">N185</span>
          </div>
          <div className="grid gap-x-4 sm:grid-cols-2">
            {s.items.map((d) => (
              <div key={d.name} className="flex items-start gap-2 border-b border-dashed border-slate-100 py-1.5">
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] text-slate-700">{d.name}</p>
                  <p className={cn('text-[13px] font-semibold', d.detail ? 'text-rose-700' : 'text-slate-300')}>{d.detail || 'ไม่มี'}</p>
                </div>
                {d.icd && <span className="mt-0.5 rounded bg-slate-100 px-1.5 py-px font-mono text-[10.5px] text-slate-500">{d.icd}</span>}
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-xl bg-slate-50 px-3 py-2">
          <Sub>Last investigations</Sub>
          {inv.map(([k, d, r]) => (
            <div key={k} className="border-b border-dashed border-slate-200 py-1.5 last:border-b-0">
              <p className="flex items-center gap-2 text-[12.5px] text-slate-700">
                {k} <span className="flex-1" /> <span className="text-[11.5px] font-semibold text-slate-500">{d ? thaiDate(d) : '—'}</span>
              </p>
              {r && <p className="text-[13px] font-semibold text-slate-900">{r}</p>}
            </div>
          ))}
          <div className="py-1.5">
            <p className="text-[12.5px] text-slate-700">DSA/PRA</p>
            <p className="text-[13px] font-semibold text-slate-900">{l.dsa || '—'}</p>
          </div>
        </div>
      </div>
    </VCard>
  );
}

// ---------- 7 นัดติดตามอาการ ----------
function Appt({ n, set }: { n: OpdNote; set: (p: Partial<OpdNote>) => void }) {
  const a = n.appt;
  const up = (p: Partial<OpdNote['appt']>) => set({ appt: { ...a, ...p } });
  const tog = (arr: string[], x: string) => (arr.includes(x) ? arr.filter((y) => y !== x) : [...arr, x]);
  const custom = a.drugTime !== '07:00' && a.drugTime !== '08:00';
  return (
    <VCard icon={Syringe} tint="#fef3c7" fg="#b45309" title="นัดติดตามอาการ · Lab ที่ส่งครั้งหน้า" badge={<Typed />}>
      <div className="flex flex-wrap gap-1.5">
        {APPT_LABS.map((l) => (
          <Toggle key={l} on={a.labs.includes(l)} onClick={() => up({ labs: tog(a.labs, l) })}>
            {l}
          </Toggle>
        ))}
      </div>
      {a.labs.length > 0 && (
        <div className="rounded-xl bg-amber-50/70 px-3 py-2.5">
          <p className="pb-1.5 text-[12px] font-semibold text-amber-800">ความถี่ (Lab ที่ไม่ต้องส่งทุกครั้ง ตั้งเป็นรอบต่อปีได้)</p>
          <div className="grid gap-x-4 gap-y-1.5 sm:grid-cols-2 xl:grid-cols-3">
            {a.labs.map((l) => (
              <label key={l} className="flex items-center gap-2 text-[12.5px] text-slate-700">
                <span className="min-w-0 flex-1 truncate">{l}</span>
                <Select className="!h-8 !w-[130px] !text-[12.5px]" value={a.yearly[l] ?? 0} onChange={(e) => up({ yearly: { ...a.yearly, [l]: Number(e.target.value) } })}>
                  <option value={0}>ทุกครั้งที่นัด</option>
                  {[1, 2, 3, 4].map((k) => (
                    <option key={k} value={k}>
                      ปีละ {k} ครั้ง
                    </option>
                  ))}
                </Select>
              </label>
            ))}
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
        <span className="text-[12.5px] font-bold text-slate-800">*Drug level at</span>
        {['07:00', '08:00'].map((t) => (
          <Toggle key={t} on={a.drugTime === t} onClick={() => up({ drugTime: t })}>
            {t.replace(':', '.')} am
          </Toggle>
        ))}
        <Toggle on={custom} onClick={() => up({ drugTime: custom ? '08:00' : '09:00' })}>
          ระบุเวลา
        </Toggle>
        {custom && <TextInput type="time" className="!h-8 !w-[120px] !text-[12.5px]" value={a.drugTime} onChange={(e) => up({ drugTime: e.target.value })} />}
        <span className="mx-1 h-5 w-px bg-slate-200" />
        {APPT_DRUGS.map((d) => (
          <Toggle key={d} on={a.drugs.includes(d)} onClick={() => up({ drugs: tog(a.drugs, d) })}>
            {d}
          </Toggle>
        ))}
      </div>
      <label className="flex items-center gap-2 text-[12.5px] text-slate-700">
        <span className="font-semibold">Lab อื่น ๆ</span>
        <TextInput className="!h-8 flex-1 !text-[12.5px]" value={a.other} onChange={(e) => up({ other: e.target.value })} placeholder="ระบุ Lab อื่น" />
      </label>
    </VCard>
  );
}

// ---------- 8 คำแนะนำหลังการตรวจรักษา ----------
function Advice({ n, set }: { n: OpdNote; set: (p: Partial<OpdNote>) => void }) {
  const a = n.advice;
  const up = (p: Partial<OpdNote['advice']>) => set({ advice: { ...a, ...p } });
  return (
    <VCard icon={MessageCircle} tint="#dbeafe" fg="#1d4ed8" title="คำแนะนำหลังการตรวจรักษา" badge={<Typed />}>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {ADVICE.map((x) => (
          <Checkbox key={x} checked={a.items.includes(x)} label={x} onChange={(on) => up({ items: on ? [...a.items, x] : a.items.filter((y) => y !== x) })} />
        ))}
      </div>
      <Textarea className="!min-h-[64px] !text-[13px]" placeholder="พยาบาลพิมพ์คำแนะนำเพิ่มเติม…" value={a.text} onChange={(e) => up({ text: e.target.value })} />
      <label className="flex items-center justify-end gap-2 text-[12.5px] text-slate-600">
        ลงชื่อ
        <TextInput className="!h-8 !w-[220px] !text-[12.5px]" value={a.nurse} onChange={(e) => up({ nurse: e.target.value })} placeholder="ชื่อ สกุล" />
        พยาบาล/เจ้าหน้าที่
      </label>
    </VCard>
  );
}

// ---------- 9 Additional treatment · Physician ----------
function Additional({ v, n, set }: { v: OpdCardVisit; n: OpdNote; set: (p: Partial<OpdNote>) => void }) {
  return (
    <VCard icon={Stethoscope} tint="#f1f5f9" fg="#334155" title="Additional treatment" badge={<Typed />}>
      <Textarea className="!min-h-[72px] !text-[13px]" placeholder="แพทย์พิมพ์ต่อจาก clinical note…" value={n.additional} onChange={(e) => set({ additional: e.target.value })} />
      <div className="flex flex-wrap gap-6 border-t border-slate-100 pt-2.5">
        <div>
          <p className="text-[12px] text-slate-500">Follow up</p>
          <p className="text-[13px] font-bold text-slate-900">{v.followUp || '—'}</p>
        </div>
        <span className="flex-1" />
        <div className="text-right">
          <p className="text-[12px] text-slate-500">Physician</p>
          <p className="text-[13px] font-bold text-slate-900">
            {v.physician || '—'} <span className="font-medium text-slate-500">M.D. · ว.{v.license || '—'}</span>
          </p>
        </div>
      </div>
    </VCard>
  );
}
