import { createContext, useContext, type CSSProperties, type ReactNode } from 'react';
import type { PersonRef } from '@/types';
import type { OpdCardVisit, OpdLabRow } from '@/services/api/imedApi';
import { ADVICE, APPT_DRUGS, APPT_LABS, SUMMARY_DX, hxFromImed, summaryFromImed, type OpdHx, type OpdNote, type OpdSummary } from '@/services/api/opdNoteApi';
import { OpdCardTop } from './OpdCardTop';
import { OpdCardScreenBody } from './OpdCardScreen';
import { fullName, thaiDate } from '@/lib/format';
import * as calc from '@/lib/opdCalc';
import { Box, FONT, VALUE } from './Sheet';

/**
 * OPD card Kidney Transplantation (Nephro) — ตารางเดียวกับแบบฟอร์ม Word ของหน้างาน (OPD_card_KT_code.docx)
 * คอลัมน์ 10 ช่องตาม tblGrid ของต้นฉบับ · แถว/ช่องรวม (gridSpan / vMerge) ตรงกับต้นฉบับ
 * ไม่แสดงโน้ตสั่งงาน (ตัวแดง/น้ำเงิน) และหมายเลขแล็บ
 * screen = หน้าจอ (OpdCardTop + OpdCardScreenBody · edit = กรอก/ติ๊กในระบบ) · ไม่ใส่ = กระดาษ (Preview / พิมพ์ / Word)
 * part: 1 = หน้า 1 (แถว 0–5) · 2 = หน้า 2 (แถว 6–13) · ไม่ใส่ = ทั้งหมด
 */
export interface OpdEdit {
  note: OpdNote;
  set: (p: Partial<OpdNote>) => void;
}

/** ความกว้างคอลัมน์ต้นฉบับ (twips) */
const GRID = [1554, 1273, 429, 283, 1856, 1401, 578, 1080, 1079, 1235];
const TOTAL = GRID.reduce((a, b) => a + b, 0);
const LINE = '1px solid #111827';
const DOT = '1px dotted #6b7280';

// ---------- ชิ้นส่วน (ระดับโมดูล — ถ้าประกาศในฟังก์ชัน React จะสร้างใหม่ทุกครั้งที่พิมพ์ ช่องพิมพ์หลุดโฟกัส) ----------
const Ctx = createContext({ fs: 11, k: 1 });

/** หัวช่อง (กระดาษตามต้นฉบับ: h ขีดเส้นใต้กลาง / b ตัวหนา / none ไม่มี) */
function Head({ title, paper = 'none', underline }: { title: string; paper?: 'h' | 'b' | 'none'; underline?: boolean }) {
  if (paper === 'h') return <div style={{ fontWeight: 700, textDecoration: 'underline', textAlign: 'center' }}>{title}</div>;
  if (paper === 'b') return <div style={{ fontWeight: 700, textDecoration: underline ? 'underline' : undefined }}>{title}</div>;
  return null;
}

/** ค่าบนเส้นประ */
function D({ v: val, w, grow, children, nw }: { v?: ReactNode; w?: number; grow?: boolean; children?: ReactNode; nw?: boolean }) {
  const { fs, k } = useContext(Ctx);
  return (
    <span style={{ display: 'inline-block', whiteSpace: nw ? 'nowrap' : undefined, borderBottom: DOT, minWidth: w ? w * k : 24, width: grow ? undefined : w ? w * k : undefined, flex: grow ? 1 : 'none', padding: '0 3px', color: VALUE, fontWeight: 500, minHeight: fs + 4, lineHeight: 1.3, boxSizing: 'border-box' }}>
      {val || children || ' '}
    </span>
  );
}
/** □ ป้าย */
function O({ on, children }: { on?: boolean; children?: ReactNode }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
      <Box on={on} />
      {children !== undefined && <span>{children}</span>}
    </span>
  );
}
/** บรรทัดในช่อง (เรียงซ้าย → ขวา ตัดบรรทัดได้) */
function L({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', columnGap: 6, rowGap: 2, ...style }}>{children}</div>;
}
/** ป้าย…ค่า หน่วย */
function V({ k, val, u }: { k: ReactNode; val?: string; u?: string }) {
  const { fs } = useContext(Ctx);
  return (
    <L style={{ flexWrap: 'nowrap', columnGap: 3 }}>
      <span style={{ flexShrink: 0 }}>{k}</span>
      <D v={val} grow nw={(val ?? '').length <= 12} />
      {/* เผื่อความกว้างหน่วย ~25% — ฟอนต์ใน Word กว้างกว่าบนเว็บ ไม่งั้นหน่วยตัดบรรทัด */}
      {u && <span style={{ flexShrink: 0, fontSize: fs - 1.5, whiteSpace: 'nowrap', minWidth: Math.round(u.length * (fs - 1.5) * 0.62 + 4) }}>{u}</span>}
    </L>
  );
}
/** เส้นประว่าง n บรรทัด (หรือข้อความ) */
function Lines({ text, min }: { text?: string; min: number }) {
  const { fs } = useContext(Ctx);
  const ls = (text ?? '').split('\n').filter(Boolean);
  return (
    <>
      {[...ls, ...Array(Math.max(0, min - ls.length)).fill('')].map((t, i) => (
        <div key={i} style={{ borderBottom: DOT, minHeight: fs + 5, color: VALUE, fontWeight: 500, whiteSpace: 'pre-wrap' }}>
          {t || ' '}
        </div>
      ))}
    </>
  );
}
/** รายการ Summary: ชื่อ … รายละเอียด (ไม่แสดงรหัส ICD) */
function DX({ name, detail }: { name: string; detail?: string }) {
  return (
    <L style={{ flexWrap: 'nowrap', columnGap: 3 }}>
      <span style={{ flexShrink: 0 }}>{name}</span>
      <D grow v={detail} />
    </L>
  );
}

/** social = Social history จากแบบฟอร์มลงทะเบียน (socialOf) — ไม่มี = ใช้ค่าจาก iMed */
/** social = Social history จากแบบฟอร์มลงทะเบียน (socialOf) — ไม่มี = ใช้ค่าจาก iMed */
export function OpdCardSheet({ p, v, note, edit, part, screen, social }: { p: PersonRef; v: OpdCardVisit; note?: OpdNote | null; edit?: OpdEdit; part?: 1 | 2; screen?: boolean; social?: string }) {
  const n = edit?.note ?? note ?? null;
  /** ค่าที่แก้ในระบบ (OpdNote) ทับค่าจาก iMed */
  const hx: OpdHx = n?.hx ?? hxFromImed(v.hx);
  const nurse = n?.nurse ?? v.nurse;
  const sum: OpdSummary = n?.summary ?? summaryFromImed(v.summary);
  const soc = social || v.hx.social;
  const td = (iso?: string) => (iso ? thaiDate(iso) : '');

  if (screen) {
    const set = edit?.set;
    return (
      <>
        <OpdCardTop p={p} v={v} hx={hx} nurse={nurse} social={soc} setHx={set ? (x) => set({ hx: { ...hx, ...x } }) : undefined} setNurse={set ? (x) => set({ nurse: { ...nurse, ...x } }) : undefined} />
        <OpdCardScreenBody p={p} v={v} n={n} set={set} sm={sum} setSm={set ? (x) => set({ summary: x }) : undefined} />
      </>
    );
  }

  // ---------- กระดาษ (Preview / พิมพ์ / Word) ----------
  const fs = 11;
  /** กระดาษแคบกว่าหน้าจอ → ย่อความยาวเส้นประ */
  const k = 0.72;
  const S = (extra?: CSSProperties): CSSProperties => ({ border: LINE, padding: '3px 5px', verticalAlign: 'top', ...extra });
  const show1 = part !== 2;
  const show2 = part !== 1;
  const get = (r: OpdLabRow[], k: string) => r.find((x) => x[0] === k);
  const lab = (r: OpdLabRow[], k: string, label: ReactNode = k, unit?: string) => {
    const x = get(r, k);
    return <V key={k} k={label} val={x?.[1]} u={unit ?? x?.[2]} />;
  };
  const { hx: h, kt, vitals: vs, drug: d, meds, last: ls } = v;
  const female = p.sex === 'female';
  const bsa = calc.bsa(vs.ht, vs.bw);
  const u = v.urine24;
  const cr = get(v.renal, 'Cr')?.[1] ?? '';
  const crcl = calc.crCl(u.totalCr, cr);
  const ureacl = calc.ureaCl(u.totalUrea, get(v.renal, 'BUN')?.[1] ?? '');
  const cvs = (['tac', 'csa', 'srl', 'evl'] as const).map((k) => [k, calc.cv(d.history[k])] as const).filter(([, c]) => c);
  const fixed = sum.items.filter((x) => (SUMMARY_DX as readonly string[]).includes(x.name));
  const extra = sum.items.filter((x) => x.name && !(SUMMARY_DX as readonly string[]).includes(x.name));
  const dx = (name: string) => fixed.find((x) => x.name === name)?.detail;
  const a = n?.appt;
  const customTime = !!a && a.drugTime !== '07:00' && a.drugTime !== '08:00';
  const col = (
    <colgroup>
      {GRID.map((w, i) => (
        <col key={i} style={{ width: `${(w / TOTAL) * 100}%` }} />
      ))}
    </colgroup>
  );
  const table: CSSProperties = { width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', fontFamily: FONT, fontSize: fs, lineHeight: 1.35, color: '#111827' };

  return (
    <Ctx.Provider value={{ fs, k }}>
      {show1 && (
        <>
          {/* หัวกระดาษ */}
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, fontFamily: FONT, fontSize: fs + 1, fontWeight: 700, whiteSpace: 'nowrap' }}>
            <span>OPD card Kidney Transplantation (Nephro) (Date :</span>
            <D v={td(v.date)} w={128} />
            <span>, time</span>
            <D v={v.time ? `${v.time} น.` : ''} w={84} />
            <span>)</span>
            <span style={{ flex: 1 }} />
            <span>โรงพยาบาลมหาวิทยาลัยนเรศวร</span>
          </div>
          <table style={table}>
            {col}
            <tbody>
              {/* 0 ข้อมูลผู้ป่วย */}
              <tr>
                <td colSpan={10} style={S()}>
                  <L style={{ fontWeight: 700 }}>
                    HN : <D v={p.hn} w={90} /> VN : <D v={v.vn} w={110} /> ชื่อ : <D v={fullName(p)} grow /> เพศ : <D v={female ? 'หญิง' : 'ชาย'} w={44} /> อายุ : <D v={String(p.age)} w={40} />
                  </L>
                  <L>
                    <O on={!!h.allergy}>แพ้ยา</O>
                    <D v={h.allergy} w={150} />
                    <span>ประจำเดือน</span>
                    <O on={hx.menses === 'ปกติ'}>ปกติ</O>
                    <O on={hx.menses === 'ผิดปกติ'}>ผิดปกติ</O>
                    <span>LMP</span>
                    <D v={hx.menses === 'หมดประจำเดือน' ? '' : hx.lmp} w={90} nw />
                    <O on={hx.menses === 'หมดประจำเดือน'}>หมดประจำเดือน</O>
                  </L>
                  <L>
                    <O on={hx.alcohol === 'ไม่ดื่ม'}>ไม่ดื่มเหล้า</O>
                    <O on={hx.alcohol === 'ดื่ม'}>ดื่มเหล้า</O>
                    <D v={hx.alcohol === 'ดื่ม' ? hx.alcoholAmt : ''} w={60} />
                    <O on={hx.smoking === 'ไม่สูบ'}>ไม่สูบบุหรี่</O>
                    <O on={hx.smoking === 'สูบ'}>สูบบุหรี่</O>
                    <D v={hx.smoking === 'สูบ' ? hx.smokingAmt : ''} w={60} />
                    <O on={hx.smoking === 'เลิกสูบแล้ว'}>เลิกสูบแล้ว</O>
                    <D v={hx.smoking === 'เลิกสูบแล้ว' ? hx.smokingAmt : ''} w={60} />
                    <span style={{ fontWeight: 700 }}>โรคประจำตัว</span>
                    <D v={hx.comorbid} grow />
                  </L>
                  <L>
                    <span>Social history:</span>
                    <D v={soc} grow />
                    <O on={!soc}>N/A.</O>
                  </L>
                  <L>
                    <span style={{ fontWeight: 700 }}>วัคซีน</span>
                    <O on={hx.vaccine === 'ครบ'}>ครบ</O>
                    <O on={hx.vaccine === 'ไม่ครบ'}>ไม่ครบ</O>
                    <span style={{ fontWeight: 700 }}>วัคซีนป้องกันโควิด</span>
                    <O on={hx.covidDoses === 0}>ไม่ได้รับ</O>
                    {[1, 2, 3, 4].map((k) => (
                      <O key={k} on={hx.covidDoses === k}>
                        {k}
                      </O>
                    ))}
                    <span>เข็มสุดท้ายเมื่อ</span>
                    <D v={hx.covidDoses > 0 ? hx.covidLast : ''} w={80} />
                    <O on={!!h.coverage}>
                      <b>สิทธิการรักษา</b>
                    </O>
                    <D v={h.coverage} grow />
                  </L>
                </td>
              </tr>
              {/* 1 Nurse note */}
              <tr>
                <td colSpan={10} style={S({ fontWeight: 700 })}>
                  <L>
                    <span>Nurse note: CC:</span>
                    <D v={nurse.cc} grow />
                  </L>
                  <L style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                    <span>PI:</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Lines text={nurse.pi} min={2} />
                    </div>
                  </L>
                </td>
              </tr>
              {/* 2 Status KT */}
              <tr>
                <td colSpan={10} style={S({ fontWeight: 700 })}>
                  <L>
                    <span>Status</span>
                    <O on={!!kt.ktDate && kt.deceased}>Deceased donor KT</O>
                    <O on={!!kt.ktDate && !kt.deceased}>Living donor KT from</O>
                    <D v={kt.donorFrom} w={130} />
                    <O on={!!kt.ktDate}>KT date</O>
                    <D v={td(kt.ktDate)} w={100} />
                    <O on={kt.hospital === 'NUH'}>NUH</O>
                    <O on={!!kt.hospital && kt.hospital !== 'NUH'}>other</O>
                    <D v={kt.hospital && kt.hospital !== 'NUH' ? kt.hospital : ''} grow />
                  </L>
                  <L>
                    <span>HLA MM A-B-DR-DQ</span>
                    <D v={kt.hlaMm} w={110} />
                    <O on={!!kt.pra}>PRA</O>
                    <D v={kt.pra} w={130} />
                    <O on={!!kt.preDsa}>pre KT DSA</O>
                    <D v={kt.preDsa} grow />
                  </L>
                  <L>
                    <span>CDC crossmatch</span>
                    <D v={kt.xm} w={130} />
                    <O on={!!kt.abo}>ABOi</O>
                    <D v={kt.abo} w={120} />
                    <O on={kt.prevKt}>Previous KT</O>
                    <O on={!!kt.cmv}>CMV IgG D/R</O>
                    <D v={kt.cmv} w={60} />
                  </L>
                </td>
              </tr>
              {/* 3 Vital sign | Cr, eGFR | Clinical note | PE | Pharmacist */}
              <tr>
                <td style={S()}>
                  <Head title="Vital sign" paper="h" />
                  <V k="BT" val={vs.bt} u="°C" />
                  <V k="PR" val={vs.pr} u="bpm" />
                  <V k="BP" val={vs.bp} u="mmHg" />
                  <V k="RR" val={vs.rr} u="/min" />
                  <V k="HT" val={vs.ht} u="cm" />
                  <V k="BW" val={vs.bw} u="kg" />
                  <V k="BMI" val={calc.fx(calc.bmi(vs.ht, vs.bw))} u="kg/m²" />
                  <V k="BSA" val={calc.fx(bsa, 2)} u="m²" />
                </td>
                <td colSpan={2} style={S()}>
                  <Head title="Cr, eGFR" paper="h" />
                  {v.crHistory.slice(0, 6).map((x) => (
                    <div key={x.date} style={{ borderBottom: DOT, fontSize: fs - 1 }}>
                      <div>{td(x.date)}</div>
                      <div style={{ color: VALUE, fontWeight: 500 }}>{[x.cr && `Cr ${x.cr}`, x.egfr && `eGFR ${x.egfr}`].filter(Boolean).join(' · ')}</div>
                    </div>
                  ))}
                </td>
                <td colSpan={2} style={S()}>
                  <Head title="Clinical note" paper="h" />
                  <Lines text={n?.clinical} min={8} />
                </td>
                <td colSpan={3} style={S()}>
                  <Head title="Physical examination" paper="h" />
                  <L>
                    <O on={!!v.pe.edema && v.pe.edema !== 'ไม่มี'}>Edema</O>
                    <D v={v.pe.edema} grow />
                  </L>
                  <L>
                    <O on={v.pe.tremor}>Tremor</O>
                    <O on={v.pe.oralUlcer}>Oral ulcer</O>
                  </L>
                  <Lines text={v.pe.text} min={4} />
                </td>
                <td colSpan={2} style={S()}>
                  <Head title="Pharmacist/Dietician note" paper="h" />
                  <Lines text={v.pharm} min={6} />
                </td>
              </tr>
              {/* 4 ระดับยา | Hematology | Renal | Chemistry | 24 hr urine | Other Lab */}
              <tr>
                <td style={S()}>
                  <Head title="ระดับยา" />
                  <O on={!!d.tac}>TAC C0</O>
                  <V k="" val={d.tac} u="ng/mL" />
                  <O on={!!(d.csa || d.csaC2)}>CSA C0/C2</O>
                  <V k="" val={d.csa || d.csaC2 ? `${d.csa}/${d.csaC2}` : ''} u="ng/mL" />
                  <O on={!!d.srl}>SRL C0</O>
                  <V k="" val={d.srl} u="ng/mL" />
                  <O on={!!d.evl}>EVL C0</O>
                  <V k="" val={d.evl} u="ng/mL" />
                </td>
                <td colSpan={3} rowSpan={2} style={S()}>
                  <Head title="Hematology" />
                  {lab(v.heme, 'Hb', 'Hb', 'g/dL')}
                  {lab(v.heme, 'Hct', 'Hct', '%')}
                  {lab(v.heme, 'MCV', 'MCV', 'fl')}
                  {lab(v.heme, 'RDW', 'RDW', '%')}
                  {lab(v.heme, 'WBC', 'WBC', '10³/uL')}
                  {lab(v.heme, 'PMNs', 'PMNs', '%')}
                  {lab(v.heme, 'ANC', 'ANC', '10³/uL')}
                  {lab(v.heme, 'Lymph', 'Lymph', '%')}
                  {lab(v.heme, 'Mono', 'Mono', '%')}
                  {lab(v.heme, 'Eo', 'Eo', '%')}
                  {lab(v.heme, 'Plt', 'Plt', '/uL')}
                  {lab(v.heme, 'Ferritin', 'Ferritin', 'ng/ml')}
                  {lab(v.heme, 'TSAT', 'TSAT', '%')}
                  {lab(v.heme, 'TIBC', 'TIBC', 'ug/dL')}
                  {lab(v.heme, 'PT/INR', 'PT/INR', 'sec')}
                  {lab(v.heme, 'PTT', 'PTT', 'sec')}
                  {lab(v.heme, 'Reticulocyte', 'Reticulocyte', '10⁶/uL')}
                </td>
                <td rowSpan={2} style={S()}>
                  <Head title="Renal · Electrolyte" />
                  {lab(v.renal, 'BUN', 'BUN', 'mg/dL')}
                  {lab(v.renal, 'Cr', 'Cr', 'mg/dL')}
                  {lab(v.renal, 'GFR MDRD-Thai', '-GFR MDRD-Thai', '')}
                  {lab(v.renal, 'GFR MDRD', '-GFR MDRD', '')}
                  {lab(v.renal, 'GFR CKD-EPI', '-GFR CKD-EPI', '')}
                  {lab(v.renal, 'Cystatin C', 'Cystatin C', 'mg/dL')}
                  {lab(v.renal, 'GFR CKD-EPI Cys', '-GFR CKD-EPI Cys', '')}
                  <V k="-GFR CKD-EPI Cr-Cys" val={calc.fx(calc.egfrCrCys(cr, get(v.renal, 'Cystatin C')?.[1] ?? '', p.age, female), 0)} />
                  {lab(v.renal, 'Na', 'Na', 'mEq/L')}
                  {lab(v.renal, 'K', 'K', 'mEq/L')}
                  {lab(v.renal, 'Cl', 'Cl', 'mEq/L')}
                  {lab(v.renal, 'HCO3⁻', 'HCO3⁻', 'mEq/L')}
                  {lab(v.renal, 'Ca', 'Ca', 'mg/dL')}
                  {lab(v.renal, 'PO4⁻', 'PO4⁻', 'mg/dL')}
                  {lab(v.renal, 'Mg', 'Mg', 'mg/dL')}
                  {lab(v.renal, 'Uric', 'Uric', 'mg/dL')}
                </td>
                <td colSpan={2} rowSpan={2} style={S()}>
                  <Head title="Chemistry" />
                  {lab(v.chem, 'FBS', 'FBS', 'mg/dL')}
                  {lab(v.chem, 'HbA1C', 'HbA1C', '%')}
                  {lab(v.chem, 'Chol', 'Chol', 'mg/dL')}
                  {lab(v.chem, 'TG', 'TG', 'mg/dL')}
                  {lab(v.chem, 'HDL', 'HDL', 'mg/dL')}
                  {lab(v.chem, 'LDL', 'LDL', 'mg/dL')}
                  {lab(v.chem, 'TP', 'TP', 'g/dL')}
                  {lab(v.chem, 'Alb', 'Alb', 'g/dL')}
                  {lab(v.chem, 'Glob', 'Glob', 'g/dL')}
                  {lab(v.chem, 'TB/DB', 'TB/DB', 'mg/dL')}
                  {lab(v.chem, 'AST/ALT', 'AST/ALT', 'u/L')}
                  {lab(v.chem, 'ALP', 'ALP', 'u/L')}
                  {lab(v.chem, 'CPK', 'CPK', 'mg/dL')}
                  <V k="Date" val={td(get(v.chem, 'iPTH')?.[3])} />
                  {lab(v.chem, 'iPTH', '-iPTH', 'pg/mL')}
                  {lab(v.chem, '25-OH vitD', '-25-OH vitD', 'ng/mL')}
                  <V k="Date" val={td(get(v.chem, 'CMV VL')?.[3])} />
                  <L style={{ flexWrap: 'nowrap', columnGap: 3 }}>
                    <O on={!!get(v.chem, 'CMV VL')?.[1]}>CMV VL</O>
                    <D v={get(v.chem, 'CMV VL')?.[1]} grow />
                    <span style={{ fontSize: fs - 1 }}>IU/mL</span>
                  </L>
                  <L style={{ flexWrap: 'nowrap', columnGap: 3 }}>
                    <O on={!!get(v.chem, 'BK VL')?.[1]}>BK VL</O>
                    <D v={get(v.chem, 'BK VL')?.[1]} grow />
                    <span style={{ fontSize: fs - 1 }}>IU/mL</span>
                  </L>
                </td>
                <td colSpan={2} rowSpan={2} style={S()}>
                  <Head title="24 hr urine" paper="b" />
                  <V k="Volume" val={u.volume} u="mL" />
                  <V k="Total Cr" val={u.totalCr} u="g" />
                  <V k="Total urea" val={u.totalUrea} u="g" />
                  <V k="Total protein" val={u.totalProtein} u="mg" />
                  <V k="DPI" val={calc.fx(calc.dpi(vs.bw, u.totalUrea), 2)} />
                  <V k="CrCl" val={calc.fx(crcl)} u="ml/min" />
                  <V k="UreaCl" val={calc.fx(ureacl)} u="ml/min" />
                  <V k="mGFR" val={calc.fx(calc.mGfr(crcl, ureacl, bsa))} u="ml/min/1.73m²" />
                  <V k="Urine Na" val={u.urineNa} u="mmol" />
                  <L style={{ flexWrap: 'nowrap', columnGap: 3 }}>
                    <O on={!!v.urine.spgr}>UA sp.gr</O>
                    <D v={v.urine.spgr} grow />
                    <span>pH</span>
                    <D v={v.urine.ph} w={30} />
                  </L>
                  <div style={{ paddingLeft: 16 }}>
                    <V k="protein" val={v.urine.protein} />
                    <V k="sugar" val={v.urine.sugar} />
                    <V k="WBC/Leu" val={v.urine.wbc} />
                    <V k="RBC/Blood" val={v.urine.rbc} />
                  </div>
                  <L style={{ flexWrap: 'nowrap', columnGap: 3 }}>
                    <O on={!!v.urine.uProt}>UPCI</O>
                    <D v={calc.fx(calc.ratio(v.urine.uProt, v.urine.uCr), 2)} grow />
                  </L>
                  <L style={{ flexWrap: 'nowrap', columnGap: 3 }}>
                    <O on={!!v.urine.uMalb}>MAU/Cr</O>
                    <D v={calc.fx(calc.ratio(v.urine.uMalb, v.urine.uCr) === null ? null : (calc.ratio(v.urine.uMalb, v.urine.uCr) as number) * 100)} grow />
                  </L>
                </td>
                <td rowSpan={2} style={S()}>
                  <Head title="Other Lab" paper="b" />
                  <Lines text={v.otherLab.join('\n')} min={2} />
                </td>
              </tr>
              {/* 5 Time / AUC / %CV */}
              <tr>
                <td style={S()}>
                  <V k="Time" val={d.time ? `${d.time} น.` : ''} />
                  <V k="AUC" val={d.auc} />
                  <V k="%CV" val={cvs.map(([k, c]) => `${k.toUpperCase()} ${calc.fx(c!.cv)}`).join(', ')} />
                </td>
              </tr>
            </tbody>
          </table>
        </>
      )}

      {show2 && (
        <table style={table}>
          {col}
          <tbody>
            {/* 6 ยา */}
            <tr>
              <td colSpan={2} style={S()}>
                <Head title="ยากดภูมิ · ป้องกันการติดเชื้อ" />
                {meds.immuno.map(([k, val]) => (
                  <V key={k} k={k} val={val} />
                ))}
              </td>
              <td colSpan={3} style={S()}>
                <Head title="ยาอื่น" />
                {meds.support.map(([k, val]) => (
                  <V key={k} k={k} val={val} />
                ))}
              </td>
              <td colSpan={3} style={S()}>
                <Head title="Other Med" paper="b" />
                <Lines text={meds.other.join('\n')} min={5} />
              </td>
              <td colSpan={2} rowSpan={2} style={S()}>
                <Head title="Review medications" paper="b" />
                <Lines text={meds.review.map((r) => `${r.drug} (${r.clinic} ${td(r.date)})`).join('\n')} min={5} />
              </td>
            </tr>
            {/* 7 การรักษาเพิ่มเติม (ไม่เกี่ยวกับการสั่งยา) */}
            <tr>
              <td colSpan={8} style={S()}>
                <Head title="การรักษาเพิ่มเติม (ไม่เกี่ยวกับการสั่งยา)" />
                <Lines text={n?.extraTx} min={1} />
              </td>
            </tr>
            {/* 8 Summary | Last investigations */}
            <tr>
              <td colSpan={6} style={S({ fontWeight: 700 })}>
                <L>
                  <span style={{ fontWeight: 700 }}>Summary:</span>
                  {(['Stable', 'Deteriorated', 'Improved graft function'] as const).map((g) => (
                    <O key={g} on={sum.graft === g}>
                      {g}
                    </O>
                  ))}
                </L>
              </td>
              <td colSpan={4} rowSpan={6} style={S()}>
                <Head title="Last investigations" paper="b" />
                <div style={{ fontWeight: 700 }}>Kidney Biopsy</div>
                <Lines text={[td(ls.biopsy.date), ls.biopsy.result].filter(Boolean).join(' · ')} min={2} />
                <div style={{ fontWeight: 700, marginTop: 4 }}>USG abdomen/ USG KUB /USG doppler renal a.</div>
                <Lines text={[ls.usg.type, td(ls.usg.date), ls.usg.result].filter(Boolean).join(' · ')} min={2} />
                <div style={{ fontWeight: 700, marginTop: 4 }}>CT abdomen / CT KUB / MRA renal a.</div>
                <Lines text={[ls.ct.type, td(ls.ct.date), ls.ct.result].filter(Boolean).join(' · ')} min={2} />
                <L style={{ fontWeight: 700, marginTop: 4, flexWrap: 'nowrap' }}>
                  <span>DSA/PRA</span>
                  <D v={ls.dsa} grow />
                </L>
                <Lines min={1} />
              </td>
            </tr>
            {/* 9 ICD10 */}
            <tr>
              <td colSpan={3} style={S({ fontWeight: 700 })}>
                <DX name="History TCMR" detail={dx('History TCMR')} />
                <DX name="History ABMR" detail={dx('History ABMR')} />
                <DX name="CNI toxicity" detail={dx('CNI toxicity')} />
                <DX name="CMV DNAemia" detail={dx('CMV DNAemia')} />
                <DX name="PyV BK viremia/BKVAN" detail={dx('PyV BK viremia/BKVAN')} />
                <DX name="Surgical complication TRAS" detail={dx('Surgical complication TRAS')} />
              </td>
              <td colSpan={3} style={S({ fontWeight: 700 })}>
                <DX name="PTDM" detail={dx('PTDM')} />
                <DX name="Malignancy" detail={dx('Malignancy')} />
                <DX name="DM/HT/DLP" detail={dx('DM/HT/DLP')} />
                {extra.slice(0, 3).map((x, i) => (
                  <DX key={i} name={x.name} detail={x.detail} />
                ))}
                <Lines min={3 - Math.min(3, extra.length)} />
              </td>
            </tr>
            {/* 10 รายละเอียดเพิ่มเติม */}
            <tr>
              <td colSpan={6} style={S()}>
                <Lines text={extra.slice(3).map((x) => [x.name, x.detail].filter(Boolean).join(' · ')).join('\n')} min={2} />
              </td>
            </tr>
            {/* 11 นัดติดตามอาการ */}
            <tr>
              <td colSpan={6} style={S({ fontWeight: 700 })}>
                <L>
                  <span style={{ textDecoration: 'underline' }}>นัดติดตามอาการ</span>
                  <span>วันที่</span>
                  <D v={td(a?.date)} w={130} />
                </L>
                <L>
                  {APPT_LABS.map((l) => (
                    <O key={l} on={!!a?.labs.includes(l)}>
                      {l}
                      {a?.labs.includes(l) && a.yearly[l] ? <span style={{ fontWeight: 400, color: VALUE }}> (ปีละ {a.yearly[l]} ครั้ง)</span> : null}
                    </O>
                  ))}
                </L>
                <L>
                  <span>*Drug level at</span>
                  <O on={a?.drugTime === '07:00'}>
                    7.00 am
                  </O>
                  <O on={a?.drugTime === '08:00'}>
                    8.00 am
                  </O>
                  <D v={customTime && a ? `${a.drugTime} น.` : ''} w={90} />
                  {APPT_DRUGS.map((x) => (
                    <O key={x} on={!!a?.drugs.includes(x)}>
                      {x}
                    </O>
                  ))}
                </L>
                <L style={{ flexWrap: 'nowrap' }}>
                  <span>Lab อื่นๆ</span>
                  <D v={[...(a?.labs.filter((x) => x && !(APPT_LABS as readonly string[]).includes(x)) ?? []), a?.other].filter(Boolean).join(', ')} grow />
                </L>
              </td>
            </tr>
            {/* 12 คำแนะนำหลังการตรวจรักษา */}
            <tr>
              <td colSpan={6} style={S()}>
                <Head title="คำแนะนำหลังการตรวจรักษา" paper="b" underline />
                <L>
                  {ADVICE.map((x) => (
                    <O key={x} on={!!n?.advice.items.includes(x)}>
                      {x}
                    </O>
                  ))}
                </L>
                <Lines text={n?.advice.text} min={1} />
                <L style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                  <span>ลงชื่อ</span>
                  <D v={n?.advice.nurse} w={180} />
                  <span>พยาบาล/เจ้าหน้าที่</span>
                </L>
                <div style={{ textAlign: 'right', paddingRight: 110 }}>(ชื่อ สกุล)</div>
              </td>
            </tr>
            {/* 13 Additional treatment · Physician */}
            <tr>
              <td colSpan={6} style={S()}>
                <Head title="Additional treatment" paper="b" />
                <Lines text={n?.additional} min={2} />
                <L style={{ justifyContent: 'center', flexWrap: 'nowrap', marginTop: 6 }}>
                  <span>Physician</span>
                  <D v={v.physician} w={200} />
                  <span>M.D.</span>
                </L>
                <L style={{ justifyContent: 'center', flexWrap: 'nowrap' }}>
                  <span>(ชื่อ สกุล ) ว.</span>
                  <D v={v.license} w={80} />
                </L>
              </td>
            </tr>
          </tbody>
        </table>
      )}
    </Ctx.Provider>
  );
}
