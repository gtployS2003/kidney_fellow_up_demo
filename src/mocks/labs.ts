import type { DoseLogDayDto, DrugDoseChangeDto, DrugLevelDto, DrugLevelPointDto, LabHistoryDto, LabSeriesDto, PersonKind } from '@/types';
import { recipientsDb } from './recipients';
import { donorsDb } from './donors';

/**
 * ข้อมูลแล็บย้อนหลัง + ระดับยากดภูมิ (เดโม)
 * - สร้างแบบคงที่จาก id ผู้ป่วย + วันผ่าตัด → เปิดกี่ครั้งก็ได้ค่าเดิม
 * - ผู้รับหลังผ่าตัด: ค่าไตสูงก่อนผ่าตัด แล้วลดลงหลังผ่าตัด · ผู้บริจาค: Cr สูงขึ้นเล็กน้อยหลังบริจาค
 * - ภายหลังแทนด้วย GET /api/{recipients|donors}/{id}/labs/history และ /recipients/{id}/drug-levels
 */

const DAY = 86400000;
const seedOf = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
function rng(seed: number) {
  let x = seed || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return ((x >>> 0) % 1000) / 1000;
  };
}
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (iso: string, n: number) => ymd(new Date(new Date(iso + 'T00:00:00').getTime() + n * DAY));
const daysBetween = (a: string, b: string) => Math.round((new Date(b + 'T00:00:00').getTime() - new Date(a + 'T00:00:00').getTime()) / DAY);
const today = () => ymd(new Date());

const POST = ['opd', 'discharge', 'postop'];
function personOf(kind: PersonKind, id: string) {
  return kind === 'recipient' ? recipientsDb.find((r) => r.id === id) : donorsDb.find((d) => d.id === id);
}
/** วันผ่าตัด (หลักเดียวกับ surgeryDateOf ในหน้าติดตาม OPD) */
function surgeryOf(kind: PersonKind, id: string): string | undefined {
  const p = personOf(kind, id);
  if (!p || !POST.includes(p.status)) return undefined;
  if (p.stageDates.surgery) return p.stageDates.surgery;
  return addDays(p.statusSince, -11);
}

// ---------- นิยามรายการแล็บ ----------
type Def = Omit<LabSeriesDto, 'values'>;
const ORD = ['Negative', 'Trace', '1+', '2+', '3+'];
/**
 * เฉพาะรายการที่มีหมายเลขแล็บ (item_id iMed) ในแบบฟอร์ม OPD card + Creatinine / eGFR (ฟอร์มให้แสดงย้อนหลัง)
 * BUN, CBC (Hb/WBC/Plt) ไม่มีหมายเลขในแบบฟอร์ม → ไม่แสดง
 */
export const LAB_DEFS: Def[] = [
  { key: 'cr', group: 'Renal function', name: 'Creatinine', thai: 'ค่าการทำงานของไต', unit: 'mg/dL', ref: '0.5 – 1.1', lo: 0.5, hi: 1.1, decimals: 1 },
  { key: 'egfr', group: 'Renal function', name: 'eGFR (CKD-EPI)', thai: 'อัตราการกรองของไต', unit: 'mL/min/1.73m²', ref: '> 60', lo: 60, hi: null, decimals: 0 },
  { key: 'na', group: 'Electrolytes', name: 'Sodium', thai: 'โซเดียม (เกลือ)', unit: 'mmol/L', ref: '135 – 145', lo: 135, hi: 145, decimals: 0 },
  { key: 'k', group: 'Electrolytes', name: 'Potassium', thai: 'โพแทสเซียม', unit: 'mmol/L', ref: '3.5 – 5.1', lo: 3.5, hi: 5.1, decimals: 1 },
  { key: 'cl', group: 'Electrolytes', name: 'Chloride', thai: 'คลอไรด์', unit: 'mmol/L', ref: '98 – 107', lo: 98, hi: 107, decimals: 0 },
  { key: 'hco3', group: 'Electrolytes', name: 'HCO3⁻', thai: 'ไบคาร์บอเนต', unit: 'mmol/L', ref: '22 – 29', lo: 22, hi: 29, decimals: 0 },
  { key: 'ca', group: 'Electrolytes', name: 'Calcium', thai: 'แคลเซียม', unit: 'mg/dL', ref: '8.6 – 10.3', lo: 8.6, hi: 10.3, decimals: 1 },
  { key: 'po4', group: 'Electrolytes', name: 'Phosphate (PO4⁻)', thai: 'ฟอสเฟต', unit: 'mg/dL', ref: '2.5 – 4.5', lo: 2.5, hi: 4.5, decimals: 1 },
  { key: 'mg', group: 'Electrolytes', name: 'Magnesium', thai: 'แมกนีเซียม', unit: 'mg/dL', ref: '1.7 – 2.4', lo: 1.7, hi: 2.4, decimals: 1 },
  { key: 'uric', group: 'Electrolytes', name: 'Uric acid', thai: 'กรดยูริก', unit: 'mg/dL', ref: '2.6 – 6.0', lo: 2.6, hi: 6.0, decimals: 1 },
  { key: 'ferritin', group: 'Iron study · Coagulation', name: 'Ferritin', thai: 'ธาตุเหล็กสะสม', unit: 'ng/mL', ref: '13 – 150', lo: 13, hi: 150, decimals: 0 },
  { key: 'tsat', group: 'Iron study · Coagulation', name: 'TSAT', thai: 'ความอิ่มตัวของธาตุเหล็ก', unit: '%', ref: '20 – 50', lo: 20, hi: 50, decimals: 0 },
  { key: 'tibc', group: 'Iron study · Coagulation', name: 'TIBC', thai: 'ความสามารถจับธาตุเหล็ก', unit: 'µg/dL', ref: '250 – 450', lo: 250, hi: 450, decimals: 0 },
  { key: 'pt', group: 'Iron study · Coagulation', name: 'PT', thai: 'การแข็งตัวของเลือด', unit: 'sec', ref: '10 – 13', lo: 10, hi: 13, decimals: 1 },
  { key: 'inr', group: 'Iron study · Coagulation', name: 'INR', thai: 'การแข็งตัวของเลือด', unit: '', ref: '0.9 – 1.1', lo: 0.9, hi: 1.1, decimals: 2 },
  { key: 'ptt', group: 'Iron study · Coagulation', name: 'PTT', thai: 'การแข็งตัวของเลือด', unit: 'sec', ref: '25 – 35', lo: 25, hi: 35, decimals: 0 },
  { key: 'retic', group: 'Iron study · Coagulation', name: 'Reticulocyte', thai: 'เม็ดเลือดแดงตัวอ่อน', unit: '%', ref: '0.5 – 2.5', lo: 0.5, hi: 2.5, decimals: 1 },
  { key: 'fbs', group: 'Chemistry · Lipid · LFT', name: 'FBS', thai: 'น้ำตาลในเลือด', unit: 'mg/dL', ref: '70 – 100', lo: 70, hi: 100, decimals: 0 },
  { key: 'chol', group: 'Chemistry · Lipid · LFT', name: 'Cholesterol', thai: 'คอเลสเตอรอล', unit: 'mg/dL', ref: '< 200', lo: 0, hi: 200, decimals: 0 },
  { key: 'tg', group: 'Chemistry · Lipid · LFT', name: 'Triglyceride', thai: 'ไตรกลีเซอไรด์', unit: 'mg/dL', ref: '< 150', lo: 0, hi: 150, decimals: 0 },
  { key: 'hdl', group: 'Chemistry · Lipid · LFT', name: 'HDL', thai: 'ไขมันดี', unit: 'mg/dL', ref: '> 40', lo: 40, hi: null, decimals: 0 },
  { key: 'ldl', group: 'Chemistry · Lipid · LFT', name: 'LDL', thai: 'ไขมันเลว', unit: 'mg/dL', ref: '< 130', lo: 0, hi: 130, decimals: 0 },
  { key: 'alb', group: 'Chemistry · Lipid · LFT', name: 'Albumin', thai: 'โปรตีนอัลบูมิน', unit: 'g/dL', ref: '3.5 – 5.2', lo: 3.5, hi: 5.2, decimals: 1 },
  { key: 'glob', group: 'Chemistry · Lipid · LFT', name: 'Globulin', thai: 'โปรตีนโกลบูลิน', unit: 'g/dL', ref: '2.0 – 3.5', lo: 2.0, hi: 3.5, decimals: 1 },
  { key: 'tb', group: 'Chemistry · Lipid · LFT', name: 'Total bilirubin', thai: 'บิลิรูบิน', unit: 'mg/dL', ref: '0.2 – 1.2', lo: 0.2, hi: 1.2, decimals: 1 },
  { key: 'db', group: 'Chemistry · Lipid · LFT', name: 'Direct bilirubin', thai: 'บิลิรูบิน', unit: 'mg/dL', ref: '0 – 0.3', lo: 0, hi: 0.3, decimals: 1 },
  { key: 'ast', group: 'Chemistry · Lipid · LFT', name: 'AST', thai: 'ค่าการทำงานของตับ', unit: 'U/L', ref: '< 40', lo: 0, hi: 40, decimals: 0 },
  { key: 'alt', group: 'Chemistry · Lipid · LFT', name: 'ALT', thai: 'ค่าการทำงานของตับ', unit: 'U/L', ref: '< 41', lo: 0, hi: 41, decimals: 0 },
  { key: 'alp', group: 'Chemistry · Lipid · LFT', name: 'ALP', thai: 'ค่าการทำงานของตับ', unit: 'U/L', ref: '40 – 129', lo: 40, hi: 129, decimals: 0 },
  { key: 'cpk', group: 'Chemistry · Lipid · LFT', name: 'CPK', thai: 'เอนไซม์กล้ามเนื้อ', unit: 'U/L', ref: '< 190', lo: 0, hi: 190, decimals: 0 },
  { key: 'ipth', group: 'Chemistry · Lipid · LFT', name: 'iPTH', thai: 'ฮอร์โมนพาราไทรอยด์', unit: 'pg/mL', ref: '15 – 65', lo: 15, hi: 65, decimals: 0 },
  { key: 'vitd', group: 'Chemistry · Lipid · LFT', name: '25-OH vitamin D', thai: 'วิตามินดี', unit: 'ng/mL', ref: '30 – 100', lo: 30, hi: 100, decimals: 0 },
  { key: 'tac', group: 'Drug level', name: 'Tacrolimus (trough)', thai: 'ระดับยากดภูมิ', unit: 'ng/mL', ref: 'เป้า 8 – 10', lo: 8, hi: 10, target: true, decimals: 1 },
  { key: 'csa', group: 'Drug level', name: 'Cyclosporine (C0)', thai: 'ระดับยากดภูมิ', unit: 'ng/mL', ref: 'เป้า 100 – 200', lo: 100, hi: 200, target: true, decimals: 0 },
  { key: 'uprot', group: 'Urine', name: 'UA protein', thai: 'โปรตีนในปัสสาวะ', unit: '', ref: 'Negative', lo: 0, hi: 0, ordinal: ORD, decimals: 0 },
  { key: 'usg', group: 'Urine', name: 'UA sp.gr', thai: 'ความถ่วงจำเพาะปัสสาวะ', unit: '', ref: '1.005 – 1.030', lo: 1.005, hi: 1.03, decimals: 3 },
  { key: 'uph', group: 'Urine', name: 'UA pH', thai: 'ความเป็นกรดด่างปัสสาวะ', unit: '', ref: '5.0 – 8.0', lo: 5, hi: 8, decimals: 1 },
  { key: 'usugar', group: 'Urine', name: 'UA sugar', thai: 'น้ำตาลในปัสสาวะ', unit: '', ref: 'Negative', lo: 0, hi: 0, ordinal: ORD, decimals: 0 },
  { key: 'uwbc', group: 'Urine', name: 'UA WBC', thai: 'เม็ดเลือดขาวในปัสสาวะ', unit: '/HPF', ref: '0 – 5', lo: 0, hi: 5, decimals: 0 },
  { key: 'urbc', group: 'Urine', name: 'UA RBC', thai: 'เม็ดเลือดแดงในปัสสาวะ', unit: '/HPF', ref: '0 – 2', lo: 0, hi: 2, decimals: 0 },
  { key: 'upci', group: 'Urine', name: 'UPCI', thai: 'โปรตีนต่อครีเอตินินในปัสสาวะ', unit: 'g/g', ref: '< 0.15', lo: 0, hi: 0.15, decimals: 2 },
  { key: 'macr', group: 'Urine', name: 'MAU/Cr', thai: 'ไข่ขาวต่อครีเอตินินในปัสสาวะ', unit: 'mg/g', ref: '< 30', lo: 0, hi: 30, decimals: 0 },
  { key: 'u24cr', group: '24 hr urine', name: 'Total creatinine', thai: 'ครีเอตินินในปัสสาวะ 24 ชม.', unit: 'g/day', ref: '0.8 – 1.8', lo: 0.8, hi: 1.8, decimals: 1 },
  { key: 'u24urea', group: '24 hr urine', name: 'Total urea', thai: 'ยูเรียในปัสสาวะ 24 ชม.', unit: 'g/day', ref: '12 – 20', lo: 12, hi: 20, decimals: 0 },
  { key: 'u24prot', group: '24 hr urine', name: 'Total protein', thai: 'โปรตีนในปัสสาวะ 24 ชม.', unit: 'mg/day', ref: '< 150', lo: 0, hi: 150, decimals: 0 },
  { key: 'u24na', group: '24 hr urine', name: 'Urine Na', thai: 'โซเดียมในปัสสาวะ 24 ชม.', unit: 'mmol/day', ref: '40 – 220', lo: 40, hi: 220, decimals: 0 },
];
/** ตรวจไม่ทุกครั้ง (ทุก n ครั้งนับจากล่าสุด) */
const EVERY: Record<string, number> = { ferritin: 3, tsat: 3, tibc: 3, retic: 3, chol: 3, tg: 3, hdl: 3, ldl: 3, cpk: 3, ipth: 3, vitd: 3, u24cr: 3, u24urea: 3, u24prot: 3, u24na: 3 };

/** ค่าในแต่ละสถานการณ์ [ESRD ก่อนผ่าตัด, ผู้รับหลังผ่าตัด, ผู้บริจาคก่อน, ผู้บริจาคหลัง, noise] */
const V: Record<string, [number, number, number, number, number]> = {
  cr: [8.0, 1.0, 0.8, 1.3, 0.03], egfr: [6, 72, 98, 62, 0.03],
  na: [137, 139, 140, 140, 0.006], k: [5.4, 4.3, 4.2, 4.3, 0.03], cl: [100, 104, 103, 103, 0.01], hco3: [19, 24, 25, 25, 0.03],
  ca: [8.6, 9.3, 9.4, 9.4, 0.02], po4: [5.8, 3.2, 3.5, 3.5, 0.04], mg: [2.2, 1.6, 2.0, 2.0, 0.03], uric: [7.4, 5.8, 5.0, 5.4, 0.03],
  ferritin: [420, 160, 120, 120, 0.04], tsat: [24, 28, 32, 32, 0.04], tibc: [230, 290, 300, 300, 0.03],
  pt: [12.4, 12.1, 11.8, 11.8, 0.02], inr: [1.05, 1.02, 1.0, 1.0, 0.02], ptt: [30, 28, 27, 27, 0.03], retic: [1.0, 1.4, 1.1, 1.1, 0.05],
  fbs: [104, 98, 90, 92, 0.04], chol: [178, 196, 185, 185, 0.03], tg: [168, 152, 120, 120, 0.04], hdl: [38, 44, 52, 52, 0.03], ldl: [112, 124, 110, 110, 0.03],
  alb: [3.6, 4.1, 4.4, 4.3, 0.02], glob: [3.2, 3.0, 2.9, 2.9, 0.03], tb: [0.5, 0.6, 0.6, 0.6, 0.05], db: [0.1, 0.2, 0.2, 0.2, 0.05],
  ast: [16, 20, 19, 19, 0.06], alt: [14, 22, 18, 18, 0.06], alp: [110, 84, 70, 72, 0.04], cpk: [120, 96, 110, 110, 0.05],
  ipth: [420, 86, 40, 52, 0.05], vitd: [18, 26, 32, 30, 0.04],
  uprot: [3, 0, 0, 0, 0], usg: [1.010, 1.015, 1.018, 1.018, 0.002], uph: [6.0, 6.0, 6.0, 6.0, 0.03], usugar: [0, 0, 0, 0, 0],
  uwbc: [3, 1, 1, 1, 0.3], urbc: [2, 1, 1, 1, 0.3], upci: [1.8, 0.12, 0.08, 0.1, 0.05], macr: [260, 18, 8, 12, 0.06],
  u24cr: [0.6, 1.2, 1.3, 1.2, 0.04], u24urea: [5, 10, 12, 11, 0.04], u24prot: [1800, 140, 90, 110, 0.05], u24na: [80, 150, 160, 150, 0.05],
};
const ESRD: Record<string, number> = Object.fromEntries(Object.entries(V).map(([k, v]) => [k, v[0]]));
const RECOVERED: Record<string, number> = Object.fromEntries(Object.entries(V).map(([k, v]) => [k, v[1]]));
const NORMAL: Record<string, number> = Object.fromEntries(Object.entries(V).map(([k, v]) => [k, v[2]]));
const DONATED: Record<string, number> = Object.fromEntries(Object.entries(V).map(([k, v]) => [k, v[3]]));
const NOISE: Record<string, number> = Object.fromEntries(Object.entries(V).map(([k, v]) => [k, v[4]]));

function recipientPost(key: string, d: number): number {
  const pre = ESRD[key];
  const post = RECOVERED[key];
  if (d < 0) return pre;
  switch (key) {
    case 'uprot':
      return d < 5 ? 2 : d < 12 ? 1 : 0;
    case 'egfr':
      return post - (post - pre) * Math.exp(-d / 10);
    case 'mg':
      return post + (pre - post) * Math.exp(-d / 10);
    default:
      return post + (pre - post) * Math.exp(-d / (key === 'cr' ? 4 : 6));
  }
}
function donorPost(key: string, d: number): number {
  if (d < 0) return NORMAL[key];
  if (key === 'uprot') return d < 3 ? 1 : 0;
  if (key === 'cr') return DONATED.cr + 0.25 * Math.exp(-d / 6);
  return DONATED[key];
}

// ---------- ระดับยา Tacrolimus (สร้างตามกฎการปรับยาจริง) ----------
export const TAC_TARGETS = [
  { fromDay: 0, toDay: 90, lo: 8, hi: 10, label: '0 – 3 เดือน' },
  { fromDay: 90, toDay: 365, lo: 6, hi: 8, label: '3 – 12 เดือน' },
  { fromDay: 365, toDay: null, lo: 5, hi: 7, label: 'หลัง 1 ปี' },
];
const targetAt = (pod: number) => TAC_TARGETS.find((t) => pod >= t.fromDay && (t.toDay === null || pod < t.toDay)) ?? TAC_TARGETS[0];
/** ระดับยา 9 ครั้งแรกหลังผ่าตัด (ทำให้เดโมเห็นทั้งสูง/ต่ำ/ในเป้า) */
const TAC_EARLY = [6.2, 9.1, 11.8, 10.4, 9.8, 10.4, 8.9, 8.9, 7.6];
const NON_TROUGH_INDEX = 5;
const FLUCONAZOLE = { from: 7, to: 20 };

function tacFor(id: string, surgery: string, postDays: number[]) {
  const r = rng(seedOf(id + 'tac'));
  let dose = 10; // mg/วัน (5 mg เช้า–เย็น)
  const doses: DrugDoseChangeDto[] = [{ date: addDays(surgery, 1), mgDay: dose, perDose: dose / 2, note: 'เริ่มยาหลังผ่าตัด' }];
  const points: DrugLevelPointDto[] = [];
  postDays.forEach((pod, i) => {
    const t = targetAt(pod);
    const level = i < TAC_EARLY.length ? TAC_EARLY[i] : Math.round((dose * 1.08 + (r() - 0.5) * 1.6) * 10) / 10;
    const trough = i !== NON_TROUGH_INDEX;
    const date = addDays(surgery, pod);
    const p: DrugLevelPointDto = { date, pod, level, hoursSinceDose: trough ? 12 + Math.round((r() - 0.5) * 2) / 2 : 2, trough, doseMgDay: dose, lo: t.lo, hi: t.hi };
    if (!trough) p.note = 'ไม่ใช่ trough (เจาะหลังกินยา 2 ชม.)';
    if (pod >= FLUCONAZOLE.from && pod <= FLUCONAZOLE.to) p.note = [p.note, 'ใช้ Fluconazole อยู่'].filter(Boolean).join(' · ');
    points.push(p);
    // ปรับยาวันถัดไป เมื่อเป็น trough และนอกช่วงเป้า (ยกเว้น 3 วันแรก)
    if (trough && pod > 3 && (level > t.hi || level < t.lo)) {
      const next = level > t.hi ? Math.max(4, dose - (level - t.hi > 1.5 ? 2 : 1)) : dose + 1;
      if (next !== dose) {
        const nd = addDays(surgery, pod + 1);
        if (nd <= today()) {
          doses.push({ date: nd, mgDay: next, perDose: next / 2, note: `${next > dose ? 'เพิ่ม' : 'ลด'}ยา ${dose / 2} → ${next / 2} mg (ผล ${level})` });
          p.note = [p.note, `${next > dose ? 'เพิ่ม' : 'ลด'}ยาเป็น ${next / 2} mg เช้า–เย็น`].filter(Boolean).join(' · ');
          dose = next;
        }
      }
    }
  });
  return { points, doses, dose };
}

/** วันที่ตรวจแล็บ: ก่อนผ่าตัด 3 ครั้ง + หลังผ่าตัดตามรอบติดตาม */
const POST_SCHEDULE = [1, 3, 8, 15, 22, 29, 43, 57, 71, 85, 113, 141, 169, 197, 253, 309, 365];

function buildDates(kind: PersonKind, id: string) {
  const surgery = surgeryOf(kind, id);
  const t = today();
  if (surgery) {
    const pod = daysBetween(surgery, t);
    const pre = [-70, -40, -5].map((d) => addDays(surgery, d));
    const postDays = POST_SCHEDULE.filter((d) => d <= pod);
    return { surgery, pre, postDays, dates: [...pre, ...postDays.map((d) => addDays(surgery, d))] };
  }
  const dates = Array.from({ length: 8 }).map((_, i) => addDays(t, -2 - (7 - i) * 21));
  return { surgery: undefined, pre: dates, postDays: [] as number[], dates };
}

export function labHistoryFor(kind: PersonKind, id: string): LabHistoryDto {
  const { surgery, dates, postDays } = buildDates(kind, id);
  const r = rng(seedOf(id));
  const tac = surgery && kind === 'recipient' ? tacFor(id, surgery, postDays) : null;
  const series: LabSeriesDto[] = [];
  for (const def of LAB_DEFS) {
    if (def.key === 'csa') continue; // เดโม: ผู้ป่วยตัวอย่างใช้ Tacrolimus ทั้งหมด · ของจริงแสดงตามยาที่ iMed ส่งมา
    if (def.key === 'tac') {
      if (!tac || !surgery) continue;
      const map = new Map(tac.points.map((p) => [p.date, p.level]));
      series.push({ ...def, values: dates.map((d) => map.get(d) ?? null) });
      continue;
    }
    const every = EVERY[def.key] ?? 1;
    const values = dates.map((d, i) => {
      if ((dates.length - 1 - i) % every !== 0) return null;
      const pod = surgery ? daysBetween(surgery, d) : -1;
      let v: number;
      if (kind === 'recipient') v = surgery ? recipientPost(def.key, pod) : ESRD[def.key];
      else v = surgery ? donorPost(def.key, pod) : NORMAL[def.key];
      if (def.ordinal) return Math.round(v);
      const n = 1 + (r() - 0.5) * 2 * NOISE[def.key];
      const f = 10 ** def.decimals;
      return Math.round(v * n * f) / f;
    });
    series.push({ ...def, values });
  }
  const last = dates[dates.length - 1];
  const pending = kind === 'recipient' && surgery ? [{ name: 'CMV PCR', sentAt: last }, { name: 'Urine culture', sentAt: last }] : kind === 'recipient' ? [{ name: 'PRA', sentAt: last }] : [];
  return { dates, surgeryDate: surgery, series, pending };
}

/** ผลการกินยาจากการบันทึกใน LINE (ย้อนหลัง n วัน) */
export function doseLogFor(id: string, days: number): DoseLogDayDto[] {
  const r = rng(seedOf(id + 'dose'));
  const all = Array.from({ length: 120 }).map((_, i) => {
    const back = 119 - i;
    const d = addDays(today(), -back);
    const am = r() > 0.012;
    const pm = r() > 0.04;
    return { date: d, am, pm: back === 4 ? false : pm }; // ให้เห็นมื้อที่ลืมใน 7 วันล่าสุดเสมอ
  });
  return all.slice(-days);
}

export function drugLevelFor(id: string): DrugLevelDto | null {
  const surgery = surgeryOf('recipient', id);
  if (!surgery) return null;
  const { postDays } = buildDates('recipient', id);
  const tac = tacFor(id, surgery, postDays);
  const log = doseLogFor(id, 120).filter((d) => d.date > surgery);
  const missed = log.flatMap((d) => [...(d.am ? [] : [{ date: d.date, slot: 'เช้า' as const }]), ...(d.pm ? [] : [{ date: d.date, slot: 'เย็น' as const }])]);
  const last30 = log.slice(-30);
  const taken = last30.reduce((s, d) => s + (d.am ? 1 : 0) + (d.pm ? 1 : 0), 0);
  const lastDose = tac.doses[tac.doses.length - 1];
  const pod = daysBetween(surgery, today());
  const nextPod = POST_SCHEDULE.find((d) => d > pod);
  return {
    drug: 'Tacrolimus',
    unit: 'ng/mL',
    surgeryDate: surgery,
    points: tac.points,
    doses: tac.doses,
    regimen: [
      { name: 'Tacrolimus', dose: `${lastDose.perDose} mg เช้า–เย็น`, monitored: true, since: lastDose.date },
      { name: 'Mycophenolate', dose: '720 mg เช้า–เย็น', monitored: false },
      { name: 'Prednisolone', dose: pod > 60 ? '5 mg เช้า' : '10 mg เช้า', monitored: false },
    ],
    targets: TAC_TARGETS,
    interactions: [{ name: 'Fluconazole', from: addDays(surgery, FLUCONAZOLE.from), to: addDays(surgery, FLUCONAZOLE.to), effect: 'เพิ่มระดับยา Tacrolimus' }],
    missed,
    adherence30: { taken, total: last30.length * 2 },
    nextTest: nextPod ? addDays(surgery, nextPod) : undefined,
  };
}
