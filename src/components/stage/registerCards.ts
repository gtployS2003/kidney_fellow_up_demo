import { Activity, Link2, Phone, User, Users, Wallet, type LucideIcon } from 'lucide-react';
import type { DonorDetailDto, RecipientDetailDto, RegistrationInfo } from '@/types';
import { STATUS_META } from '@/lib/status';
import { thaiDate } from '@/lib/format';

export type RowTone = 'blue' | 'violet' | 'green' | 'muted';
export interface RegisterCard {
  title: string;
  icon: LucideIcon;
  tone: { fg: string; bg: string };
  rows: [label: string, value: string, tone?: RowTone][];
}
/** การ์ดแยกเป็นคอลัมน์ (ตามแบบใน Figma: ข้อมูลส่วนตัว | ฐานะ + การติดต่อ | ครอบครัว + ข้อสุดท้าย) */
export type RegisterLayout = RegisterCard[][];

const T = {
  blue: { fg: '#2563eb', bg: '#dbeafe' },
  amber: { fg: '#b45309', bg: '#fef3c7' },
  pink: { fg: '#db2777', bg: '#fce7f3' },
  sky: { fg: '#0284c7', bg: '#e0f2fe' },
  teal: { fg: '#0d9488', bg: '#ccfbf1' },
};
const dash = (v?: string | number | null) => (v === undefined || v === null || v === '' ? '—' : String(v));
const baht = (n?: number) => (n === undefined ? '—' : `${n.toLocaleString('th-TH')} บาท`);
const fullName = (p: { prefix: string; firstName: string; lastName: string }) => `${p.prefix}${p.firstName} ${p.lastName}`;
const RRT = { HD: 'ฟอกเลือด (HD)', PD: 'ล้างไตทางช่องท้อง (PD)', none: 'ยังไม่ได้บำบัด' } as const;

type Person = (RecipientDetailDto | DonorDetailDto) & { registration?: RegistrationInfo };

function personal(p: Person): RegisterCard {
  const g = p.registration;
  return {
    title: 'ข้อมูลส่วนตัว',
    icon: User,
    tone: T.blue,
    rows: [
      ['ชื่อ-นามสกุล', fullName(p)],
      ['HN', p.hn],
      ['เลขบัตรประชาชน', p.nationalId],
      ['วันเกิด / อายุ', `${thaiDate(p.birthDate)} · ${p.age} ปี`],
      ['กรุ๊ปเลือด', `${p.bloodGroup} Rh${p.rh}`],
      ['เชื้อชาติ / สัญชาติ', `${dash(g?.ethnicity)} / ${dash(g?.nationality)}`],
      ['สถานภาพ', dash(g?.maritalStatus)],
      ['การศึกษาสูงสุด', dash(g?.education)],
      ['อาชีพ', g?.occupation === 'อื่นๆ' ? dash(g.occupationOther) : dash(g?.occupation)],
    ],
  };
}

function economic(g?: RegistrationInfo): RegisterCard {
  return {
    title: 'ฐานะและสิทธิการรักษา',
    icon: Wallet,
    tone: T.amber,
    rows: [
      ['รายได้ / เดือน', baht(g?.income)],
      ['รายจ่าย / เดือน', baht(g?.expense)],
      ['เงินออมสำรอง', baht(g?.savings)],
      ['สิทธิการรักษา', dash(g?.coverage)],
    ],
  };
}

function contact(p: Person, extraAddress?: string): RegisterCard {
  const g = p.registration;
  return {
    title: 'การติดต่อ',
    icon: Phone,
    tone: T.sky,
    rows: [
      ['ที่อยู่', extraAddress ? `${extraAddress} · ${p.address}` : p.address],
      ['โทรศัพท์ 1', dash(p.phone)],
      ['โทรศัพท์ 2', dash(g?.phone2)],
      ['LINE ID', dash(p.lineId), p.lineId ? 'green' : 'muted'],
    ],
  };
}

function family(g: RegistrationInfo | undefined, withAddress: boolean): RegisterCard {
  const rows: RegisterCard['rows'] = [
    ['พี่น้อง / บุตร', `${dash(g?.siblings)} คน / ${dash(g?.children)} คน`],
    ['ญาติที่ติดต่อได้', dash(g?.relative.name)],
  ];
  if (withAddress) rows.push(['ที่อยู่ญาติ', g?.relative.sameAddress ? 'ที่อยู่เดียวกับผู้ป่วย' : dash(g?.relative.address)]);
  rows.push(['โทรศัพท์ญาติ 1', dash(g?.relative.phone1)], ['โทรศัพท์ญาติ 2', dash(g?.relative.phone2)]);
  return { title: 'ครอบครัวและญาติ', icon: Users, tone: T.pink, rows };
}

/** ผู้รับ: หัวข้อ 1–6 ของแบบฟอร์มข้อมูลผู้ป่วยก่อนเข้ารับการปลูกถ่ายไต */
export function recipientRegisterCards(rec: RecipientDetailDto): RegisterLayout {
  const g = rec.registration;
  const donors = rec.intendedDonors.filter((d) => d.firstName);
  const prev = g?.prevTransplant;
  return [
    [personal(rec)],
    [economic(g), contact(rec)],
    [
      family(g, true),
      {
        title: 'ผู้ประสงค์บริจาค & การบำบัด',
        icon: Activity,
        tone: T.teal,
        rows: [
          donors.length ? ['ผู้ประสงค์บริจาค', donors.map((d) => `${d.firstName} ${d.lastName} (${d.relation})${d.donorId ? ' ✓' : ''}`).join(', '), 'blue'] : ['ผู้ประสงค์บริจาค', 'ไม่มี → รอไตจากสภากาชาด', 'violet'],
          ['การบำบัดปัจจุบัน', RRT[rec.rrt]],
          ['เริ่มบำบัด', rec.rrtStart ? thaiDate(rec.rrtStart) : '—'],
          ['เคยปลูกถ่ายไต', prev ? `เคย · ${[prev.date && thaiDate(prev.date), prev.hospital].filter(Boolean).join(' · ')}` : 'ไม่เคย'],
        ],
      },
    ],
  ];
}

/** ผู้บริจาค: หัวข้อ 1–6 ของ Donor Registration Form */
export function donorRegisterCards(d: DonorDetailDto): RegisterLayout {
  const g = d.registration;
  return [
    [personal(d)],
    [economic(g), contact(d, g?.sameAddressAsRecipient ? 'ใช้ที่อยู่เดียวกับผู้รับไต' : undefined)],
    [
      family(g, false),
      {
        title: 'ผู้รับไต & ประเภทผู้บริจาค',
        icon: Link2,
        tone: T.teal,
        rows: [
          ['ประเภทผู้บริจาค', d.caseType === 'living' ? 'ผู้บริจาคมีชีวิต (Living donor)' : 'ผู้บริจาคจากสภากาชาด', 'violet'],
          ['ผู้รับไต', d.recipient.hn ? `${d.recipient.name} · HN ${d.recipient.hn}` : d.recipient.name, 'blue'],
          ['ความสัมพันธ์', dash(d.relation)],
          ['สถานะผู้รับ', d.recipient.status ? STATUS_META[d.recipient.status].label : '—'],
        ],
      },
    ],
  ];
}
