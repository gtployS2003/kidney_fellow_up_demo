import type { DonorCreateDto, RecipientCreateDto, RegistrationInfo } from '@/types';

const MARITAL = ['สมรส', 'โสด', 'สมรส', 'หม้าย', 'สมรส'];
const EDU = ['ปริญญาตรี', 'มัธยมศึกษา', 'ปวส.', 'ประถมศึกษา', 'ปวช.', 'อนุปริญญา'];
const JOB = ['พนักงานเอกชน', 'ธุรกิจส่วนตัว/ค้าขาย', 'รับราชการ', 'ไม่ได้ประกอบอาชีพ', 'รัฐวิสาหกิจ', 'อื่นๆ'];
const COVER = ['ประกันสังคม', 'เบิกราชการ', 'หลักประกันสุขภาพ (30 บาท)', 'รัฐวิสาหกิจ', 'จ่ายเอง'];
const REL_FIRST = ['สุดา', 'มาลี', 'ประเสริฐ', 'วันดี', 'สมศักดิ์', 'จันทร์เพ็ญ'];

/** ข้อมูลลงทะเบียนตัวอย่าง (เดโม) — คงที่ต่อคนจาก seed */
export function mockRegistration(seed: number, lastName: string, registeredAt: string, kind: 'recipient' | 'donor'): RegistrationInfo {
  const i = seed % 6;
  const job = JOB[i];
  const relFirst = REL_FIRST[(seed + (kind === 'donor' ? 3 : 0)) % REL_FIRST.length];
  return {
    filledDate: registeredAt,
    ethnicity: 'ไทย',
    nationality: 'ไทย',
    maritalStatus: MARITAL[seed % MARITAL.length],
    education: EDU[i],
    occupation: job,
    occupationOther: job === 'อื่นๆ' ? 'เกษตรกร' : undefined,
    income: [25000, 15000, 32000, 9000, 41000, 12000][i],
    expense: [18000, 12000, 20000, 8500, 26000, 10000][i],
    savings: [80000, 20000, 150000, 5000, 300000, 30000][i],
    coverage: COVER[seed % COVER.length],
    phone2: seed % 3 === 0 ? `055-${String(100 + seed * 7).slice(-3)}-456` : undefined,
    siblings: (seed % 4) + 1,
    children: seed % 3,
    relative: {
      name: `${seed % 2 ? 'นาย' : 'นาง'}${relFirst} ${lastName}`,
      phone1: `089-876-${String(5000 + seed * 37).slice(-4)}`,
      phone2: seed % 4 === 1 ? `081-222-${String(1000 + seed * 11).slice(-4)}` : undefined,
      sameAddress: kind === 'recipient' ? seed % 3 !== 2 : undefined,
      address: kind === 'recipient' && seed % 3 === 2 ? '45/8 ม.2 ต.บ้านคลอง อ.เมือง จ.พิษณุโลก 65000' : undefined,
    },
    prevTransplant: kind === 'recipient' ? (seed % 7 === 4 ? { date: '2015-03-10', hospital: 'รพ.ศิริราช' } : null) : undefined,
    sameAddressAsRecipient: kind === 'donor' ? seed % 2 === 0 : undefined,
  };
}

/** แปลงข้อมูลฟอร์มลงทะเบียน → RegistrationInfo (ส่วนที่ iMed ไม่มี) */
export function registrationFromForm(dto: RecipientCreateDto | DonorCreateDto): RegistrationInfo {
  const num = (v: string) => (v === '' || v == null ? undefined : Number(String(v).replace(/,/g, '')) || 0);
  const r = 'prevTransplant' in dto ? dto : null;
  const d = 'sameAddressAsRecipient' in dto ? dto : null;
  return {
    filledDate: dto.filledDate,
    ethnicity: dto.ethnicity || 'ไทย',
    nationality: dto.nationality || 'ไทย',
    maritalStatus: dto.maritalStatus,
    education: dto.education,
    occupation: dto.occupation,
    occupationOther: dto.occupationOther || undefined,
    income: num(dto.income),
    expense: num(dto.expense),
    savings: num(dto.savings),
    coverage: dto.coverage,
    phone2: dto.phone2 || undefined,
    siblings: num(dto.siblings),
    children: num(dto.children),
    relative: {
      name: `${dto.relativeFirstName} ${dto.relativeLastName}`.trim(),
      phone1: dto.relativePhone1,
      phone2: dto.relativePhone2 || undefined,
      sameAddress: r ? r.relativeSameAddress : undefined,
      address: r && !r.relativeSameAddress ? r.relativeAddress || undefined : undefined,
    },
    prevTransplant: r ? (r.prevTransplant === 'yes' ? { date: r.prevTransplantDate || undefined, hospital: r.prevTransplantHospital || undefined } : null) : undefined,
    sameAddressAsRecipient: d ? d.sameAddressAsRecipient : undefined,
  };
}
