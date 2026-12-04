/**
 * ค่าคำนวณใน OPD card KT (สูตรตาม comment ในแบบฟอร์ม OPD_card_KT_code.docx)
 * ทุกฟังก์ชันคืน null เมื่อข้อมูลไม่ครบ → หน้าจอแสดง “—”
 */
const num = (s: string | number | undefined | null): number | null => {
  if (s === undefined || s === null || s === '') return null;
  const n = typeof s === 'number' ? s : parseFloat(String(s).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
};

/** BMI = BW / (HT m)² */
export function bmi(htCm: string, bwKg: string): number | null {
  const h = num(htCm), w = num(bwKg);
  return h && w ? w / (h / 100) ** 2 : null;
}

/** BSA (Mosteller) = √(HT cm × BW kg / 3600) */
export function bsa(htCm: string, bwKg: string): number | null {
  const h = num(htCm), w = num(bwKg);
  return h && w ? Math.sqrt((h * w) / 3600) : null;
}

/** DPI = {[(0.031 × BW) + Total urea (g)] × 6.25} / BW  (g/kg/day) */
export function dpi(bwKg: string, totalUreaG: string): number | null {
  const w = num(bwKg), u = num(totalUreaG);
  return w && u !== null ? ((0.031 * w + u) * 6.25) / w : null;
}

/**
 * CrCl = [urine Cr (mg/dL) × Volume (mL)] / [serum Cr (mg/dL) × 1440]
 * iMed ให้ Total Cr เป็น g/วัน → urine Cr (mg/dL) × Volume (mL) = Total Cr (g) × 100,000
 */
export function crCl(totalCrG: string, serumCr: string): number | null {
  const t = num(totalCrG), s = num(serumCr);
  return t !== null && s ? (t * 100000) / (s * 1440) : null;
}

/**
 * UreaCl = [urine urea (mg/dL) × Volume (mL)] / [BUN (mg/dL) × 1440]
 * Total urea (g/วัน, urea nitrogen) × 100,000 = urine urea (mg/dL) × Volume (mL)
 */
export function ureaCl(totalUreaG: string, bun: string): number | null {
  const t = num(totalUreaG), b = num(bun);
  return t !== null && b ? (t * 100000) / (b * 1440) : null;
}

/** mGFR = [(CrCl + UreaCl) × 1.73 / BSA] / 2  (mL/min/1.73m²) */
export function mGfr(cr: number | null, urea: number | null, bsaM2: number | null): number | null {
  return cr !== null && urea !== null && bsaM2 ? ((cr + urea) * 1.73) / bsaM2 / 2 : null;
}

/**
 * CKD-EPI Creatinine-Cystatin (2021)
 * 135 × min(Scr/κ,1)^α × max(Scr/κ,1)^-0.544 × min(Scys/0.8,1)^-0.323 × max(Scys/0.8,1)^-0.778 × 0.9961^Age × 0.963 [หญิง]
 * κ = 0.7 (หญิง) / 0.9 (ชาย) · α = -0.219 (หญิง) / -0.144 (ชาย)
 */
export function egfrCrCys(scr: string, scys: string, age: number, female: boolean): number | null {
  const cr = num(scr), cy = num(scys);
  if (!cr || !cy || !age) return null;
  const k = female ? 0.7 : 0.9;
  const a = female ? -0.219 : -0.144;
  return (
    135 *
    Math.min(cr / k, 1) ** a *
    Math.max(cr / k, 1) ** -0.544 *
    Math.min(cy / 0.8, 1) ** -0.323 *
    Math.max(cy / 0.8, 1) ** -0.778 *
    0.9961 ** age *
    (female ? 0.963 : 1)
  );
}

/** %CV ระดับยา 10 ครั้งล่าสุด = SD × 100 / mean (SD แบบตัวอย่าง n−1) */
export function cv(levels: number[]): { n: number; mean: number; sd: number; cv: number } | null {
  const x = levels.slice(-10);
  if (x.length < 2) return null;
  const mean = x.reduce((a, b) => a + b, 0) / x.length;
  const sd = Math.sqrt(x.reduce((a, b) => a + (b - mean) ** 2, 0) / (x.length - 1));
  return { n: x.length, mean, sd, cv: (sd * 100) / mean };
}

/** UPCI / MAU-Cr = ค่าตัวตั้ง ÷ urine creatinine */
export function ratio(a: string, b: string): number | null {
  const x = num(a), y = num(b);
  return x !== null && y ? x / y : null;
}

export const fx = (n: number | null, d = 1) => (n === null ? '' : n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
