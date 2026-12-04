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
    labs: string[];
    /** ส่ง Lab เป็นรอบต่อปี เช่น { 'Vitamin D': 2 } = ปีละ 2 ครั้ง */
    yearly: Record<string, number>;
    drugTime: string; // '07:00' | '08:00' | เวลาที่ระบุเอง
    drugs: string[];
    other: string;
  };
  advice: { items: string[]; text: string; nurse: string };
  additional: string;
  savedAt?: string;
  savedBy?: string;
}

/** รายการ Lab ในส่วน “นัดติดตามอาการ” (ตามแบบฟอร์ม) */
export const APPT_LABS = [
  'CBC', 'BUN, Cr, Electrolyte', 'Ca, P, Alb', 'Uric acid', 'Mg', 'Ferritin, Iron study', 'Vitamin D', 'iPTH', 'UA',
  'urine protein/urine creatinine', 'urine microalbumin/urine creatinine', '24-hr urine for urea, creatinine, protein', '2–4-hr urine for Na',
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

/** /api/recipients/{id}/opd-notes/{vn} */
export const opdNoteApi = {
  async get(personId: string, vn: string, latest: boolean): Promise<OpdNote> {
    if (!USE_MOCK) return http(`/recipients/${personId}/opd-notes/${encodeURIComponent(vn)}`);
    return mockDelay(store.get(vn) ?? sample(vn, latest), 150);
  },
  async save(personId: string, note: OpdNote): Promise<OpdNote> {
    if (!USE_MOCK) return http(`/recipients/${personId}/opd-notes/${encodeURIComponent(note.vn)}`, { method: 'PUT', body: JSON.stringify(note) });
    const saved = { ...note, savedAt: new Date().toISOString(), savedBy: 'ผู้ใช้ปัจจุบัน' };
    store.set(note.vn, saved);
    return mockDelay(saved, 250);
  },
};
