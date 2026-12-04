import type { PersonRef } from '@/types';
import { USE_MOCK, http, imedDelay } from './client';

// ===== OPD card KT — ดึงจาก iMed (แพทย์/พยาบาลบันทึกใน iMed ตามปกติ · ระบบนี้ดูและพิมพ์ได้อย่างเดียว) =====

/** [ชื่อ, ค่า, หน่วย, วันที่ผล (ใส่เมื่อไม่ใช่วันตรวจ เช่น iPTH, CMV VL)] — ค่าว่าง = ไม่มีผลใน VN นี้ */
export type OpdLabRow = [string, string, string, string?];
/** กลุ่ม Lab (ใช้ในหน้าอื่น / รายงาน) */
export interface OpdLabGroup {
  title: string;
  date?: string;
  rows: OpdLabRow[];
}
/** รายการใน Summary — ชื่อ + รายละเอียดที่แพทย์พิมพ์เพิ่ม (detail ว่าง = ไม่มี) */
export interface OpdDx {
  name: string;
  detail: string;
}
/** ค่าแล็บที่สั่งแล้วแต่ผลยังไม่ออก (iMed ส่งสถานะมา) · ค่าว่าง = ไม่ได้ตรวจ */
export const LAB_PENDING = 'รอผล';
/**
 * OPD card KT 1 ครั้ง (1 VN) — เรียงตามแบบฟอร์ม OPD card Kidney Transplantation (Nephro)
 * ข้อมูลส่วนนี้มาจาก iMed (ดูอย่างเดียว) · ส่วนที่กรอกในระบบ KT อยู่ที่ OpdNote (opdNoteApi)
 */
export interface OpdCardVisit {
  vn: string;
  date: string;
  time: string;
  opd: string;
  /** ประวัติ (ติ๊กใน iMed แล้ว link มา) */
  hx: {
    allergy: string; // '' = ไม่แพ้
    menses: '' | 'ปกติ' | 'ผิดปกติ' | 'หมดประจำเดือน'; // '' = ไม่เกี่ยว (ชาย)
    lmp: string;
    alcohol: string | null; // null = ไม่ดื่ม · ข้อความ = ดื่ม (ปริมาณ)
    smoking: string | null; // null = ไม่สูบ
    social: string; // '' = N/A
    comorbid: string;
    vaccine: '' | 'ครบ' | 'ไม่ครบ';
    covid: { doses: number; last: string }; // 0 = ไม่ได้รับ
    coverage: string;
  };
  nurse: { cc: string; pi: string };
  kt: {
    deceased: boolean;
    donorFrom: string;
    ktDate: string;
    hospital: string; // 'NUH' หรือชื่อโรงพยาบาลอื่น
    hlaMm: string;
    pra: string;
    preDsa: string;
    xm: string;
    abo: string; // ABOi ('' = ไม่ใช่)
    prevKt: boolean;
    cmv: string;
  };
  vitals: { bt: string; pr: string; bp: string; rr: string; ht: string; bw: string };
  /** Lab Cr, eGFR ย้อนหลัง 6 เดือน พร้อมวันที่ (ใหม่ → เก่า) · ผลออกไม่พร้อมกันได้: '' = ไม่มีผล · LAB_PENDING = รอผล */
  crHistory: { date: string; cr: string; egfr: string }[];
  pe: { edema: string; tremor: boolean; oralUlcer: boolean; text: string };
  pharm: string;
  drug: { tac: string; csa: string; csaC2: string; srl: string; evl: string; time: string; auc: string; history: Record<'tac' | 'csa' | 'srl' | 'evl', number[]> };
  heme: OpdLabRow[];
  /** BUN · Cr · GFR · Cystatin C · Electrolyte (eGFR CKD-EPI Cr-Cys คำนวณในหน้าจอ) */
  renal: OpdLabRow[];
  /** FBS · Lipid · LFT · CPK · iPTH · Vit D · CMV/BK VL */
  chem: OpdLabRow[];
  urine24: { volume: string; totalCr: string; totalUrea: string; totalProtein: string; urineNa: string };
  urine: { spgr: string; ph: string; protein: string; sugar: string; wbc: string; rbc: string; uProt: string; uCr: string; uMalb: string };
  otherLab: string[];
  meds: { immuno: [string, string][]; support: [string, string][]; other: string[]; /** ยาจากแพทย์ท่านอื่น 3 เดือนก่อนวันตรวจ (ไม่รวมคลินิก KT) */ review: { date: string; clinic: string; drug: string }[] };
  summary: { graft: 'Stable' | 'Deteriorated' | 'Improved graft function'; items: OpdDx[] };
  last: { biopsy: { date: string; result: string }; usg: { type: string; date: string; result: string }; ct: { type: string; date: string; result: string }; dsa: string };
  followUp: string;
  physician: string;
  license: string;
}
export interface OpdCardDto {
  updatedAt: string;
  visits: OpdCardVisit[];
}

/** ประวัติการปรับยา / ภาวะแทรกซ้อน (ดึงจาก iMed) */
export interface ImedMedAdjust {
  date: string;
  drug: string;
  from: string;
  to: string;
  reason: string;
}
export interface ImedComplication {
  date: string;
  type: string;
  detail: string;
  admit: string;
}

/** 2026-08-23 → 23 Aug 2026 (รูปแบบที่แพทย์เขียนในฟอร์มเดิม) */
const enDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
const addDays = (iso: string, n: number) => {
  const d = new Date(iso);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

function sampleCard(p: PersonRef): OpdCardDto {
  const kt = p.stageDates.surgery ?? addDays(p.statusSince, -11);
  const deceased = p.caseType === 'redcross';
  const female = p.sex === 'female';
  const offsets = [15, 22, 36, 50];
  const cr = ['1.3', '1.1', '1.0', '1.0'];
  const egfr = ['58', '71', '79', '79'];
  const tac = [9.2, 8.9, 8.9, 7.6];
  const tacHist = [6.1, 7.4, 8.8, 10.2, 9.6, 9.2, 8.4, 9.2, 8.9, 8.9, 7.6];
  const visits = offsets.map((o, i): OpdCardVisit => {
    const date = addDays(kt, o);
    const last = i === offsets.length - 1;
    /** หลังผ่าตัดเจาะ Cr ถี่ก่อนมาตรวจ OPD ครั้งแรก · บางวันมีแต่ Cr (eGFR ออกไม่พร้อมกัน) */
    const early = [
      { date: addDays(kt, 1), cr: '4.8', egfr: '12' },
      { date: addDays(kt, 3), cr: '2.6', egfr: '' },
      { date: addDays(kt, 5), cr: '1.9', egfr: '38' },
      { date: addDays(kt, 8), cr: '1.5', egfr: '50' },
      { date: addDays(kt, 11), cr: '', egfr: '54' },
    ];
    const crH = [...early, ...offsets.slice(0, i + 1).map((x, j) => ({ date: addDays(kt, x), cr: cr[j], egfr: egfr[j] }))];
    return {
      vn: `${1000 + i}/${String(64 + i * 17).padStart(6, '0')}`,
      date,
      time: '09:30',
      opd: '99',
      hx: {
        allergy: 'Penicillin (ผื่น)',
        menses: female ? 'ปกติ' : '',
        lmp: female ? enDate(addDays(date, -12)) : '',
        alcohol: null,
        smoking: null,
        social: 'อยู่กับคู่สมรส · ทำงานบริษัท',
        comorbid: 'HT, DLP',
        vaccine: 'ไม่ครบ',
        covid: { doses: 3, last: 'ส.ค. 2565' },
        coverage: 'ข้าราชการ',
      },
      nurse: { cc: last ? 'มาตามนัด ไม่มีอาการผิดปกติ' : 'มาตามนัด', pi: last ? 'ปัสสาวะออกดี ไม่มีไข้ ไม่บวม' : 'แผลแห้งดี ปัสสาวะออกดี' },
      kt: { deceased, donorFrom: deceased ? '' : 'ญาติ (พี่ชาย)', ktDate: kt, hospital: 'NUH', hlaMm: '2-0-2-2', pra: '70% T cell', preDsa: 'positive DR5 (5,000 MFI)', xm: 'Negative', abo: '', prevKt: false, cmv: '+/-' },
      vitals: { bt: '37', pr: ['88', '84', '80', '101'][i], bp: ['132/84', '130/82', '128/80', '130/80'][i], rr: '18', ht: '168', bw: ['66', '65.5', '65', '65'][i] },
      crHistory: crH.reverse(),
      pe: { edema: 'ไม่มี', tremor: false, oralUlcer: false, text: last ? 'Graft: no tenderness · แผลผ่าตัดหายดี' : 'Graft: no tenderness · แผลแห้งดี' },
      pharm: last ? 'แนะนำกินยา Tacrolimus ตรงเวลา 8.00 / 20.00 น.' : '',
      drug: { tac: String(tac[i]), csa: '', csaC2: '', srl: '', evl: '', time: '08:00', auc: '', history: { tac: tacHist.slice(0, 8 + i), csa: [], srl: [], evl: [] } },
      heme: [
        ['Hb', '10.0', 'g/dL'], ['Hct', '30', '%'], ['MCV', '80', 'fl'], ['RDW', '14', '%'], ['WBC', '5,000', '10³/uL'], ['PMNs', '76', '%'], ['ANC', '3.8', '10³/uL'], ['Lymph', '20', '%'], ['Mono', '3', '%'], ['Eo', '1', '%'], ['Plt', '130,000', '/uL'],
        ['Ferritin', last ? '420' : '', 'ng/mL'], ['TSAT', last ? '28' : '', '%'], ['TIBC', last ? '240' : '', 'ug/dL'], ['PT/INR', '13/1.1', 'sec'], ['PTT', '28', 'sec'], ['Reticulocyte', '', '10⁶/uL'],
      ],
      renal: [
        ['BUN', ['22', '20', '19', '20'][i], 'mg/dL'], ['Cr', cr[i], 'mg/dL'], ['GFR MDRD-Thai', '', 'mL/min'], ['GFR MDRD', '', 'mL/min'], ['GFR CKD-EPI', egfr[i], 'mL/min'], ['Cystatin C', last ? '1.15' : '', 'mg/L'], ['GFR CKD-EPI Cys', last ? '68' : '', 'mL/min'],
        ['Na', '137', 'mEq/L'], ['K', '4.4', 'mEq/L'], ['Cl', '107', 'mEq/L'], ['HCO3⁻', '24', 'mEq/L'], ['Ca', '9.2', 'mg/dL'], ['PO4⁻', '3.5', 'mg/dL'], ['Mg', '1.7', 'mg/dL'], ['Uric', '6.0', 'mg/dL'],
      ],
      chem: [
        ['FBS', '99', 'mg/dL'], ['HbA1C', '6.5', '%'], ['Chol', last ? '198' : '', 'mg/dL'], ['TG', last ? '160' : '', 'mg/dL'], ['HDL', last ? '45' : '', 'mg/dL'], ['LDL', last ? '121' : '', 'mg/dL'], ['TP', '7.0', 'g/dL'], ['Alb', '4.0', 'g/dL'], ['Glob', '3.0', 'g/dL'], ['TB/DB', '0.6/0.2', 'mg/dL'], ['AST/ALT', '18/22', 'u/L'], ['ALP', '80', 'u/L'], ['CPK', '', 'u/L'],
        ['iPTH', '86', 'pg/mL', addDays(kt, 14)], ['25-OH vitD', '24', 'ng/mL', addDays(kt, 14)], ['CMV VL', last ? '2,000' : 'ND', 'IU/mL', date], ['BK VL', 'ND', 'IU/mL', addDays(kt, 30)],
      ],
      urine24: i % 2 === 1 || last ? { volume: '2,400', totalCr: '1.2', totalUrea: '10', totalProtein: '250', urineNa: '150' } : { volume: '', totalCr: '', totalUrea: '', totalProtein: '', urineNa: '' },
      urine: { spgr: '1.015', ph: '6.0', protein: 'trace', sugar: 'neg', wbc: '0-1/neg', rbc: '1-2/neg', uProt: '30', uCr: '100', uMalb: '25' },
      otherLab: last ? ['Urine culture: no growth'] : [],
      meds: {
        immuno: [['Tacrolimus', last ? '(1) 3.5-0-3.5 mg' : '(1) 3-0-3 mg'], ['Ciclosporin', ''], ['Sirolimus', ''], ['Everolimus', ''], ['MMF/MPF', 'MMF (250) 3-0-3'], ['Azathioprine', ''], ['Prednisolone', i < 2 ? '(5) 4 tab OD' : '(5) 2 tab OD'], ['Bactrim (400/80)', '1 tab OD'], ['Acyclovir (200)', '1 tab BID']],
        support: [['Lasix', '(40) 1 tab OD'], ['Sodamint', '(300) 2 tab TID'], ['CaCO₃', '(1,000) 1 tab TID'], ['Vit D2 (20,000 iu)', '1 cap/wk'], ['Statin', 'Atorvastatin (40) ½ tab hs'], ['PPI', 'Omeprazole (20) 1 cap OD'], ['ESA', '']],
        other: ['Chelated Mg 1 tab BID'],
        review: [
          { date: addDays(date, -12), clinic: 'อายุรกรรมหัวใจ', drug: 'Amlodipine (10) 1 tab OD' },
          { date: addDays(date, -12), clinic: 'อายุรกรรมหัวใจ', drug: 'Aspirin (81) 1 tab OD pc' },
          { date: addDays(date, -27), clinic: 'จักษุ', drug: 'Artificial tears 1 drop qid' },
          { date: addDays(date, -55), clinic: 'อายุรกรรมต่อมไร้ท่อ', drug: 'Metformin (500) 1 tab BID' },
          { date: addDays(date, -55), clinic: 'อายุรกรรมต่อมไร้ท่อ', drug: 'Calcium + Vit D 1 tab OD' },
          { date: addDays(date, -70), clinic: 'ผิวหนัง', drug: 'Clobetasol cream ทาบาง bid' },
          { date: addDays(date, -70), clinic: 'ผิวหนัง', drug: 'Cetirizine (10) 1 tab hs' },
          { date: addDays(date, -84), clinic: 'ER', drug: 'Ondansetron (4) 1 tab prn' },
        ].filter((r) => r.date >= addDays(date, -90)),
      },
      summary: {
        graft: i === 0 ? 'Improved graft function' : 'Stable',
        items: [
          { name: 'History TCMR', detail: '' },
          { name: 'History ABMR', detail: '' },
          { name: 'CNI toxicity', detail: '' },
          { name: 'CMV DNAemia', detail: last ? 'CMV VL 2,000 IU/mL · ติดตาม' : '' },
          { name: 'PyV BK viremia/BKVAN', detail: '' },
          { name: 'Surgical complication TRAS', detail: '' },
          { name: 'PTDM', detail: '' },
          { name: 'Malignancy', detail: '' },
          { name: 'DM/HT/DLP', detail: 'HT, DLP' },
        ],
      },
      last: {
        biopsy: { date: '', result: '' },
        usg: { type: 'USG doppler renal a.', date: addDays(kt, 3), result: 'No transplant renal artery stenosis' },
        ct: { type: '', date: '', result: '' },
        dsa: `${enDate(addDays(kt, 14))} · DR5 (2,000 MFI)`,
      },
      followUp: last ? '2 สัปดาห์' : '1 สัปดาห์',
      physician: 'นพ.สมเกียรติ วงศ์ไทย',
      license: '12345',
    };
  });
  return { updatedAt: `${visits[visits.length - 1].date}T10:42:00`, visits: visits.reverse() };
}

/** ผู้บริจาค: ฟอร์มเดียวกัน · ส่วนที่ไม่เกี่ยว (Status KT, ระดับยากดภูมิ, ยากดภูมิ) ว่าง */
function sampleDonorCard(p: PersonRef): OpdCardDto {
  const base = sampleCard(p);
  const cr = ['1.4', '1.3', '1.3', '1.2'];
  const egfr = ['58', '62', '63', '66'];
  const visits = [...base.visits].reverse().map((v, i): OpdCardVisit => ({
    ...v,
    hx: { ...v.hx, allergy: '', comorbid: '', social: 'ทำงานบริษัท' },
    nurse: { cc: 'มาตามนัดหลังบริจาคไต', pi: 'แผลแห้งดี ไม่มีปวด ปัสสาวะออกดี' },
    kt: { deceased: false, donorFrom: '', ktDate: '', hospital: '', hlaMm: '', pra: '', preDsa: '', xm: '', abo: '', prevKt: false, cmv: '' },
    vitals: { ...v.vitals, pr: '76', bp: ['128/80', '124/78', '122/78', '120/76'][i] },
    // ช่วงหลังผ่าตัด 5 จุดแรกใช้ค่าเดิม · จุดที่มาตรวจ OPD ใช้ค่าของผู้บริจาค
    crHistory: v.crHistory.map((h, j) => {
      const k = v.crHistory.length - 1 - j - 5;
      return k >= 0 ? { ...h, cr: cr[k] ?? h.cr, egfr: egfr[k] ?? h.egfr } : h;
    }),
    pe: { edema: 'ไม่มี', tremor: false, oralUlcer: false, text: 'แผลผ่าตัดแห้งดี' },
    pharm: '',
    drug: { tac: '', csa: '', csaC2: '', srl: '', evl: '', time: '', auc: '', history: { tac: [], csa: [], srl: [], evl: [] } },
    renal: v.renal.map((r) => (r[0] === 'Cr' ? ['Cr', cr[i], r[2]] : r[0] === 'GFR CKD-EPI' ? ['GFR CKD-EPI', egfr[i], r[2]] : r)) as OpdLabRow[],
    chem: v.chem.filter((r) => r[0] !== 'CMV VL' && r[0] !== 'BK VL'),
    meds: { immuno: v.meds.immuno.map(([k]) => [k, ''] as [string, string]), support: v.meds.support.map(([k]) => [k, ''] as [string, string]), other: ['Paracetamol (500) 1 tab prn'], review: [] },
    summary: { graft: 'Stable', items: v.summary.items.map((x) => ({ ...x, detail: '' })) },
    last: { biopsy: { date: '', result: '' }, usg: { type: '', date: '', result: '' }, ct: { type: '', date: '', result: '' }, dsa: '' },
  }));
  return { ...base, visits: visits.reverse() };
}

function sampleMeds(p: PersonRef): ImedMedAdjust[] {
  const kt = p.stageDates.surgery ?? addDays(p.statusSince, -11);
  return [
    { date: addDays(kt, 50), drug: 'Tacrolimus', from: '3-0-3 mg', to: '3.5-0-3.5 mg', reason: 'TAC C0 7.6 (ต่ำกว่าเป้า 8–10)' },
    { date: addDays(kt, 36), drug: 'Prednisolone', from: '4 tab OD', to: '2 tab OD', reason: 'ลดขนาดตามแผน' },
  ];
}
function sampleComps(p: PersonRef): ImedComplication[] {
  const kt = p.stageDates.surgery ?? addDays(p.statusSince, -11);
  return [{ date: addDays(kt, 50), type: 'CMV / BK virus', detail: 'CMV DNAemia · CMV VL 2,000 · ติดตาม OPD', admit: 'ไม่ admit' }];
}

/** module “iMed” ฝั่ง backend: /api/imed/{recipients|donors}/{id}/... (อ่านอย่างเดียว) */
export const imedApi = {
  async opdCard(p: PersonRef, kind: 'recipient' | 'donor' = 'recipient'): Promise<OpdCardDto> {
    if (!USE_MOCK) return http(`/imed/${kind === 'recipient' ? 'recipients' : 'donors'}/${p.id}/opd-card`);
    return imedDelay(kind === 'donor' ? sampleDonorCard(p) : sampleCard(p));
  },
  async medAdjust(kind: 'recipient' | 'donor', p: PersonRef, filled: boolean): Promise<ImedMedAdjust[]> {
    if (!USE_MOCK) return http(`/imed/${kind === 'recipient' ? 'recipients' : 'donors'}/${p.id}/med-adjust`);
    return imedDelay(filled && kind === 'recipient' ? sampleMeds(p) : []);
  },
  async complications(kind: 'recipient' | 'donor', p: PersonRef, filled: boolean): Promise<ImedComplication[]> {
    if (!USE_MOCK) return http(`/imed/${kind === 'recipient' ? 'recipients' : 'donors'}/${p.id}/complications`);
    return imedDelay(filled && kind === 'recipient' ? sampleComps(p) : []);
  },
};
