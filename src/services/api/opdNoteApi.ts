import type { PersonKind } from '@/types';
import type { OpdCardVisit } from './imedApi';
import { USE_MOCK, http, mockDelay } from './client';

/**
 * ส่วนของ OPD card ที่ “กรอกในระบบ KT” (ไม่ได้มาจาก iMed) — 1 แถวต่อ 1 VN
 * Clinical note (แพทย์พิมพ์) · การรักษาเพิ่มเติม (ไม่เกี่ยวกับการสั่งยา) · นัดติดตามอาการ · คำแนะนำหลังตรวจ · Additional treatment
 */
export interface OpdNote {
  vn: string;
  clinical: string;
  extraTx: string;
  appt: {
    /** วันที่นัด (ISO) */
    date?: string;
    labs: string[];
    /** ส่ง Lab เป็นรอบต่อปี เช่น { 'Vitamin D': 2 } = ปีละ 2 ครั้ง */
    yearly: Record<string, number>;
    drugTime: string; // '07:00' | '08:00' | เวลาที่ระบุเอง
    drugs: string[];
    other: string;
  };
  advice: { items: string[]; text: string; nurse: string };
  additional: string;
  /** ประวัติที่ติ๊ก/แก้ในระบบ (ค่าเริ่มต้นจาก iMed ของ VN นั้น) — ไม่มี = ใช้ค่าจาก iMed */
  hx?: OpdHx;
  /** Nurse note (CC 1 บรรทัด · PI 2 บรรทัด) — ไม่มี = ใช้ค่าจาก iMed */
  nurse?: { cc: string; pi: string };
  /** Summary ที่แพทย์ติ๊ก/พิมพ์รายละเอียด (ค่าเริ่มต้นจาก iMed) — ไม่มี = ใช้ค่าจาก iMed */
  summary?: OpdSummary;
  savedAt?: string;
  savedBy?: string;
}

export interface OpdHx {
  menses: '' | 'ปกติ' | 'ผิดปกติ' | 'หมดประจำเดือน';
  lmp: string;
  alcohol: '' | 'ไม่ดื่ม' | 'ดื่ม';
  alcoholAmt: string;
  smoking: '' | 'ไม่สูบ' | 'สูบ' | 'เลิกสูบแล้ว';
  smokingAmt: string;
  comorbid: string;
  vaccine: '' | 'ครบ' | 'ไม่ครบ';
  /** -1 = ยังไม่ระบุ · 0 = ไม่ได้รับ · 1–4 เข็ม */
  covidDoses: number;
  covidLast: string;
}

export type Graft = '' | 'Stable' | 'Deteriorated' | 'Improved graft function';
export interface OpdSummary {
  graft: Graft;
  /** รายการที่แพทย์เพิ่มทีละรายการ (เลือกจาก SUMMARY_DX หรือพิมพ์เอง) · ไม่แสดงรหัส ICD */
  items: { name: string; detail: string }[];
}
/** รายการวินิจฉัยตามแบบฟอร์ม (ตัวเลือกตอนเพิ่ม) */
export const SUMMARY_DX = ['History TCMR', 'History ABMR', 'CNI toxicity', 'CMV DNAemia', 'PyV BK viremia/BKVAN', 'Surgical complication TRAS', 'PTDM', 'Malignancy', 'DM/HT/DLP'] as const;

/** Summary เริ่มต้น: สถานะ graft จาก iMed · รายการวินิจฉัยเริ่มว่าง (แพทย์กด + เพิ่มทีละรายการ) */
export function summaryFromImed(s: OpdCardVisit['summary']): OpdSummary {
  return { graft: s.graft, items: [] };
}

/** ค่าเริ่มต้นของประวัติจาก iMed (VN นั้น) */
export function hxFromImed(h: OpdCardVisit['hx']): OpdHx {
  const quit = (x: string | null) => !!x && /^เลิก/.test(x.trim());
  return {
    menses: h.menses,
    lmp: h.lmp,
    alcohol: h.alcohol === null ? 'ไม่ดื่ม' : 'ดื่ม',
    alcoholAmt: h.alcohol ?? '',
    smoking: h.smoking === null ? 'ไม่สูบ' : quit(h.smoking) ? 'เลิกสูบแล้ว' : 'สูบ',
    smokingAmt: quit(h.smoking) ? (h.smoking ?? '').replace(/^เลิกสูบ(แล้ว)?\s*/, '') : h.smoking ?? '',
    comorbid: h.comorbid,
    vaccine: h.vaccine,
    covidDoses: h.covid.doses,
    covidLast: h.covid.last,
  };
}

/** รายการ Lab ในส่วน “นัดติดตามอาการ” (ตามแบบฟอร์ม) */
export const APPT_LABS = [
  'CBC', 'BUN, Cr, Electrolyte', 'Ca, P, Alb', 'Uric acid', 'Mg', 'Ferritin, Iron study', 'Vitamin D', 'iPTH', 'UA',
  'urine protein/urine creatinine', 'urine microalbumin/urine creatinine', '24-hr urine for urea, creatinine, protein', '4-hr urine for Na',
  'FBS', 'HbA1c', 'Lipid profile', 'LFTs', 'CPK', 'PT/INR', 'PTT',
] as const;
export const APPT_DRUGS = ['CSA', 'TAC', 'SRL', 'EVL', 'MPA'] as const;
export const ADVICE = ['การมาตรวจตามนัด', 'การทานยา', 'งดสูบบุหรี่/ดื่มสุรา', 'การดูแลเท้า', 'การปฏิบัติตัวที่ถูกต้อง', 'การทานอาหาร', 'การเช็ดตัวลดไข้', 'การสังเกตอาการผิดปกติที่ต้องกลับมารักษาซ้ำ'] as const;

const store = new Map<string, OpdNote>();

function sample(vn: string, latest: boolean): OpdNote {
  return {
    vn,
    clinical: latest ? 'สบายดี ไม่มีไข้ · TAC C0 7.6 ต่ำกว่าเป้า 8–10 → เพิ่ม Tacrolimus เป็น 3.5-0-3.5 mg' : 'สบายดี ไม่มีไข้ แผลแห้งดี',
    extraTx: '',
    appt: {
      labs: ['CBC', 'BUN, Cr, Electrolyte', 'Ca, P, Alb', 'Mg', 'UA', 'urine protein/urine creatinine', 'Vitamin D', 'iPTH'],
      yearly: { 'Vitamin D': 2, iPTH: 2 },
      drugTime: '08:00',
      drugs: ['TAC'],
      other: '',
    },
    advice: { items: ['การมาตรวจตามนัด', 'การทานยา', 'การสังเกตอาการผิดปกติที่ต้องกลับมารักษาซ้ำ'], text: '', nurse: 'พย.วิภา สุขใจ' },
    additional: '',
  };
}

const base = (kind: PersonKind, personId: string) => `/${kind === 'recipient' ? 'recipients' : 'donors'}/${personId}/opd-notes`;

function sampleDonor(vn: string): OpdNote {
  return {
    vn,
    clinical: 'สบายดี แผลผ่าตัดหายดี ไม่มีปวด · ความดันปกติ',
    extraTx: '',
    appt: { labs: ['BUN, Cr, Electrolyte', 'UA', 'urine protein/urine creatinine'], yearly: {}, drugTime: '08:00', drugs: [], other: '' },
    advice: { items: ['การมาตรวจตามนัด', 'การทานอาหาร', 'การสังเกตอาการผิดปกติที่ต้องกลับมารักษาซ้ำ'], text: 'ดื่มน้ำวันละ 2–3 ลิตร · หลีกเลี่ยงยาแก้ปวดกลุ่ม NSAIDs', nurse: 'พย.วิภา สุขใจ' },
    additional: '',
  };
}

/** /api/{recipients|donors}/{id}/opd-notes/{vn} */
export const opdNoteApi = {
  async get(kind: PersonKind, personId: string, vn: string, latest: boolean): Promise<OpdNote> {
    if (!USE_MOCK) return http(`${base(kind, personId)}/${encodeURIComponent(vn)}`);
    return mockDelay(store.get(vn) ?? (kind === 'donor' ? sampleDonor(vn) : sample(vn, latest)), 150);
  },
  async save(kind: PersonKind, personId: string, note: OpdNote): Promise<OpdNote> {
    if (!USE_MOCK) return http(`${base(kind, personId)}/${encodeURIComponent(note.vn)}`, { method: 'PUT', body: JSON.stringify(note) });
    const saved = { ...note, savedAt: new Date().toISOString(), savedBy: 'ผู้ใช้ปัจจุบัน' };
    store.set(note.vn, saved);
    return mockDelay(saved, 250);
  },
};
