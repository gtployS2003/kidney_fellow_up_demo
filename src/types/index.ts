// ===== DTO ที่ใช้ร่วมกับ ASP.NET Core Web API (ตั้งชื่อให้ตรงกับ C# record ฝั่ง backend) =====

export type CaseType = 'living' | 'redcross';
export type Sex = 'male' | 'female';
export type BloodGroup = 'A' | 'B' | 'O' | 'AB';

/** สถานะผู้รับ — เปลี่ยนอัตโนมัติตามขั้นตอนที่เสร็จ (backend เป็นผู้คำนวณ) */
export type RecipientStatus =
  | 'evaluation'
  | 'passed'
  | 'mrb'
  | 'waitingRedCross'
  | 'matching'
  | 'waitingSurgery'
  | 'postop'
  | 'discharge'
  | 'opd';

/** ขั้นตอนการรักษาหลัก 5 ขั้น */
export type StageKey = 'register' | 'preop' | 'surgery' | 'discharge' | 'opd';

export interface HlaTyping {
  A: [string, string];
  B: [string, string];
  DR: [string, string];
  DQ?: [string, string];
}

export interface IntendedDonor {
  firstName: string;
  lastName: string;
  age?: number | '';
  relation: string;
  /** ลงทะเบียนเป็นผู้บริจาคในระบบแล้ว */
  donorId?: string;
}

export interface RecipientSummaryDto {
  id: string;
  hn: string;
  prefix: string;
  firstName: string;
  lastName: string;
  sex: Sex;
  age: number;
  bloodGroup: BloodGroup;
  rh: '+' | '-';
  caseType: CaseType;
  status: RecipientStatus;
  statusSince: string;
  registeredAt: string;
  pra?: number;
  evaluation?: { done: number; total: number };
  matchedDonor?: { donorId?: string; name: string; relation: string };
  note?: string;
}

/** ข้อมูลจากแบบฟอร์มลงทะเบียนที่ iMed ไม่มี (ผู้รับและผู้บริจาคใช้ชุดเดียวกัน · DB v5 อยู่ใน kt.Person) */
export interface RegistrationInfo {
  filledDate: string;
  ethnicity: string;
  nationality: string;
  maritalStatus: string;
  education: string;
  occupation: string;
  occupationOther?: string;
  income?: number;
  expense?: number;
  savings?: number;
  /** สิทธิการรักษา (ระบบจริงแสดงจาก rights ของ GetPatientInfoHD) */
  coverage: string;
  phone2?: string;
  siblings?: number;
  children?: number;
  relative: { name: string; phone1: string; phone2?: string; sameAddress?: boolean; address?: string };
  /** ผู้รับ: ประวัติปลูกถ่ายไต (null = ไม่เคย) */
  prevTransplant?: { date?: string; hospital?: string } | null;
  /** ผู้บริจาค: ใช้ที่อยู่เดียวกับผู้รับไต */
  sameAddressAsRecipient?: boolean;
}

export interface RecipientDetailDto extends RecipientSummaryDto {
  phone: string;
  lineId?: string;
  nationalId: string;
  birthDate: string;
  address: string;
  rrt: 'HD' | 'PD' | 'none';
  rrtStart?: string;
  hla?: HlaTyping;
  redCrossQueueNo?: string;
  redCrossSince?: string;
  physician: string;
  intendedDonors: IntendedDonor[];
  stageDates: Partial<Record<StageKey, string>>;
  registration?: RegistrationInfo;
}

export interface RecipientDashboardDto {
  total: number;
  living: number;
  redcross: number;
  waitingRedCross: number;
  mrb: number;
  waitingSurgery: number;
}

export interface RecipientQuery {
  search?: string;
  status?: RecipientStatus | 'all';
  caseType?: CaseType | 'all';
}

/** ฟอร์มลงทะเบียนผู้รับ (ตามแบบฟอร์มกระดาษ + LINE ID) */
export interface RecipientCreateDto {
  filledDate: string;
  prefix: string;
  bloodGroup: string;
  firstName: string;
  lastName: string;
  hn: string;
  nationalId: string;
  birthDate: string;
  ethnicity: string;
  nationality: string;
  maritalStatus: string;
  education: string;
  occupation: string;
  occupationOther: string;
  income: string;
  expense: string;
  savings: string;
  coverage: string;
  address: string;
  phone1: string;
  phone2: string;
  lineId: string;
  siblings: string;
  children: string;
  relativeFirstName: string;
  relativeLastName: string;
  relativeAddress: string;
  relativeSameAddress: boolean;
  relativePhone1: string;
  relativePhone2: string;
  hasIntendedDonor: string; // 'yes' | 'no' | ''
  intendedDonors: IntendedDonor[];
  rrt: string; // 'HD' | 'PD' | 'none' | ''
  rrtStart: string;
  prevTransplant: string; // 'yes' | 'no'
  prevTransplantDate: string;
  prevTransplantHospital: string;
}

// ===== ข้อมูลร่วมของ “บุคคล” (ผู้รับ / ผู้บริจาค) ที่ใช้ในแถบขั้นตอนและฟอร์ม =====
export type PersonKind = 'recipient' | 'donor';

export interface PersonRef {
  id: string;
  prefix: string;
  firstName: string;
  lastName: string;
  hn: string;
  age: number;
  sex: Sex;
  bloodGroup: BloodGroup;
  rh: '+' | '-';
  caseType: CaseType;
  status: RecipientStatus;
  statusSince: string;
  registeredAt: string;
  evaluation?: { done: number; total: number };
  stageDates: Partial<Record<StageKey, string>>;
}

// ===== Module: Donor =====
export interface DonorRecipientRef {
  id?: string;
  name: string;
  hn?: string;
  bloodGroup?: BloodGroup;
  rh?: '+' | '-';
  status?: RecipientStatus;
}

export interface DonorSummaryDto {
  id: string;
  hn: string;
  prefix: string;
  firstName: string;
  lastName: string;
  sex: Sex;
  age: number;
  bloodGroup: BloodGroup;
  rh: '+' | '-';
  /** living = ผู้บริจาคมีชีวิต (มีคู่แล้ว) · redcross = ไตจากสภากาชาด (บันทึกหลังผู้รับผ่าตัด) */
  caseType: CaseType;
  status: RecipientStatus;
  statusSince: string;
  registeredAt: string;
  evaluation?: { done: number; total: number };
  /** ความสัมพันธ์ของผู้บริจาคกับผู้รับ เช่น พี่ชาย */
  relation: string;
  recipient: DonorRecipientRef;
  note?: string;
  /** เฉพาะสภากาชาด */
  redCrossCode?: string;
  sourceHospital?: string;
  recipientSurgeryDate?: string;
}

export interface DonorDetailDto extends DonorSummaryDto {
  phone: string;
  lineId?: string;
  nationalId: string;
  birthDate: string;
  address: string;
  physician: string;
  stageDates: Partial<Record<StageKey, string>>;
  registration?: RegistrationInfo;
}

export interface DonorDashboardDto {
  total: number;
  living: number;
  redcross: number;
  mrb: number;
  waitingSurgery: number;
}

export interface DonorQuery {
  search?: string;
  status?: RecipientStatus | 'all';
  caseType?: CaseType | 'all';
}

/** ฟอร์มลงทะเบียนผู้บริจาค (ตามแบบฟอร์ม Donor Registration) */
export interface DonorCreateDto {
  filledDate: string;
  recipientId: string;
  relation: string;
  prefix: string;
  bloodGroup: string;
  firstName: string;
  lastName: string;
  hn: string;
  nationalId: string;
  birthDate: string;
  ethnicity: string;
  nationality: string;
  maritalStatus: string;
  education: string;
  occupation: string;
  occupationOther: string;
  income: string;
  expense: string;
  savings: string;
  coverage: string;
  address: string;
  sameAddressAsRecipient: boolean;
  phone1: string;
  phone2: string;
  lineId: string;
  siblings: string;
  children: string;
  relativeFirstName: string;
  relativeLastName: string;
  relativePhone1: string;
  relativePhone2: string;
}

// ===== Module: Matching (จับคู่ผู้บริจาค) =====
/** ค่าที่สภากาชาดแจ้ง — ใช้ค้นหาเท่านั้น ไม่บันทึก */
export interface HlaQuery {
  abo: BloodGroup | '';
  A: [string, string];
  B: [string, string];
  DR: [string, string];
  DQ?: [string, string];
}

export interface MatchCandidateDto {
  recipientId: string;
  name: string;
  hn: string;
  age: number;
  sex: Sex;
  bloodGroup: BloodGroup;
  rh: '+' | '-';
  aboIdentical: boolean;
  hla: HlaTyping;
  mismatch: { A: number; B: number; DR: number; DQ?: number; total: number };
  pra?: number;
  waitingSince?: string;
  nationalId: string;
}

export type MatchResult = 'received' | 'notReceived' | 'rejected';

export interface MatchingInProgressDto {
  recipientId: string;
  name: string;
  hn: string;
  age: number;
  sex: Sex;
  bloodGroup: BloodGroup;
  rh: '+' | '-';
  pra?: number;
  waitingSince?: string;
  startedAt: string;
  confirmedBy: string;
}

export interface MatchHistoryDto {
  id: string;
  recipientId: string;
  name: string;
  hn: string;
  startedAt: string;
  result: MatchResult;
  reason: string;
  confirmedBy: string;
  recordedBy: string;
}

export interface SendCandidateDto {
  recipientId: string;
  name: string;
  hn: string;
  nationalId: string;
  bloodGroup: BloodGroup;
  rh: '+' | '-';
  hla?: HlaTyping;
  pra?: number;
  mrbPassedAt: string;
  phone: string;
  isNew: boolean;
  matching: boolean;
}

export interface SendRoundDto {
  id: string;
  sentAt: string;
  sentBy: string;
  count: number;
  format: 'Excel' | 'PDF';
  recipientIds: string[];
}

export type ChecklistDecision = '' | 'pass' | 'fail';
export interface ChecklistItemDto {
  key: string;
  label: string;
  group?: 'Consult' | 'Vaccine';
  /** ข้อมูลจาก iMed */
  date?: string;
  comment?: string;
  /** ไม่เกี่ยวข้อง (ตามเพศ) */
  na?: boolean;
  decision: ChecklistDecision;
  note?: string;
}

export interface PairChecklistDto {
  pairId: string;
  recipient: { id: string; name: string; hn: string; sex: Sex; age: number; bloodGroup: BloodGroup; rh: '+' | '-' };
  donor: { id: string; name: string; hn: string; sex: Sex; age: number; bloodGroup: BloodGroup; rh: '+' | '-'; relation: string };
  recipientItems: ChecklistItemDto[];
  donorItems: ChecklistItemDto[];
  syncedAt: string;
}

/** checklist ของคน 1 คน (ใน flow ก่อนผ่าตัด) · ผู้รับที่ยังไม่มีผู้บริจาค → donor ว่าง */
export type PersonChecklistDto = Omit<PairChecklistDto, 'donor'> & { donor?: PairChecklistDto['donor'] };

export interface MatchingDashboardDto {
  waitingRedCross: number;
  inProgress: number;
  livingPairs: number;
  receivedThisMonth: number;
  rejectedThisMonth: number;
  lastSent?: SendRoundDto;
  newSinceLastSent: number;
}

// ===== Module: Appointments (นัดหมาย) =====
export type ResultStatus = 'ok' | 'wait' | 'none';
export interface AppointmentDto {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  /** ไม่มี = นัด MRB (ประชุม ไม่ผูกกับผู้ป่วยรายคน) */
  personKind?: PersonKind;
  personId?: string;
  name?: string;
  hn?: string;
  stage: string;
  type: string;
  room: string;
  doctor: string;
  resultStatus: ResultStatus;
  /** imed = ดึงจาก iMed (แก้ไม่ได้) · manual = สร้างในระบบ */
  source: 'imed' | 'manual';
  note?: string;
}
/** สร้างนัดในระบบได้เฉพาะนัด MRB (ไม่ระบุผู้ป่วย) */
export interface AppointmentCreateDto {
  date: string;
  time: string;
  type: string;
  room: string;
  doctor: string;
  note: string;
}
/** ผู้ป่วยที่เข้า MRB ได้ = จบ evaluation แล้ว (สถานะ รอ MRB) */
export interface MrbCandidateDto {
  kind: PersonKind;
  id: string;
  name: string;
  hn: string;
  stage: string;
}

// ===== ผลตรวจ Lab (จาก iMed) =====
export interface LabItemDto {
  group: string;
  name: string;
  value: string;
  unit: string;
  ref: string;
  flag?: 'H' | 'L';
  previous?: string;
  trend: number[];
}
export interface LabResultDto {
  reportedAt: string;
  dates: string[];
  items: LabItemDto[];
  pending: { name: string; sentAt: string }[];
}

// ===== Trend ผลแล็บย้อนหลัง (จาก iMed) =====
/** ค่าย้อนหลังของแล็บ 1 รายการ — values เรียงตาม LabHistoryDto.dates (เก่า → ใหม่), null = ไม่ได้ตรวจวันนั้น */
export interface LabSeriesDto {
  key: string;
  group: string;
  name: string;
  /** ชื่อภาษาไทยที่ผู้ป่วยเข้าใจ (ใช้ใน LINE OA) */
  thai: string;
  unit: string;
  ref: string;
  lo: number;
  /** null = ไม่มีเพดาน เช่น eGFR > 60 */
  hi: number | null;
  /** true = เป็นช่วงเป้าหมายของยา ไม่ใช่ค่าปกติ */
  target?: boolean;
  /** ผลแบบระดับ เช่น ['Negative','Trace','1+','2+','3+'] — values เป็น index */
  ordinal?: string[];
  decimals: number;
  values: (number | null)[];
}
export interface LabHistoryDto {
  dates: string[];
  surgeryDate?: string;
  series: LabSeriesDto[];
  pending: { name: string; sentAt: string }[];
}

// ===== ระดับยากดภูมิ =====
export interface DrugTargetRange {
  fromDay: number;
  toDay: number | null;
  lo: number;
  hi: number;
  label: string;
}
export interface DrugLevelPointDto {
  date: string;
  pod: number;
  level: number;
  hoursSinceDose: number;
  /** false = ไม่ใช่ trough (เจาะหลังกินยา) — ไม่ใช้ตัดสินปรับยา */
  trough: boolean;
  doseMgDay: number;
  lo: number;
  hi: number;
  note?: string;
}
export interface DrugDoseChangeDto {
  date: string;
  mgDay: number;
  perDose: number;
  note: string;
}
export interface DrugRegimenDto {
  name: string;
  dose: string;
  monitored: boolean;
  since?: string;
}
export interface DoseLogDayDto {
  date: string;
  am: boolean;
  pm: boolean;
}
export interface DrugLevelDto {
  drug: string;
  unit: string;
  surgeryDate: string;
  points: DrugLevelPointDto[];
  doses: DrugDoseChangeDto[];
  regimen: DrugRegimenDto[];
  /** ช่วงเป้าตามระยะหลังผ่าตัด — ตั้งค่าหลังบ้าน (ค่าตัวอย่าง) */
  targets: DrugTargetRange[];
  interactions: { name: string; from: string; to: string; effect: string }[];
  /** มื้อที่ลืมกินยา (จากการบันทึกใน LINE) */
  missed: { date: string; slot: 'เช้า' | 'เย็น' }[];
  adherence30: { taken: number; total: number };
  nextTest?: string;
}

// ===== Phase 1: บทความความรู้ (แสดงใน LINE OA) =====
export type ArticleAudience = 'recipient' | 'donor';
export type ArticlePhase = 'all' | 'preop' | 'postop';
export type ArticleSex = 'all' | 'female' | 'male';
export type ArticleStatus = 'draft' | 'published';
export interface ArticleDto {
  id: string;
  title: string;
  category: string;
  readMin: number;
  audience: ArticleAudience[];
  phase: ArticlePhase;
  sex: ArticleSex;
  featured: boolean;
  status: ArticleStatus;
  /** ชื่อไฟล์ภาพปก (เดโม: ไม่อัปโหลดจริง) */
  cover?: string;
  content: string;
  todos: string[];
  updatedAt: string;
  updatedBy: string;
}

// ===== Phase 1: ข้อมูลที่ผู้ป่วยบันทึกผ่าน LINE =====
export interface BpEntry {
  at: string;
  sys: number;
  dia: number;
  pulse: number;
}
export interface FluidDay {
  date: string;
  intake: number;
  urine: number;
}
export interface WeightEntry {
  date: string;
  kg: number;
}
export interface AdherenceWeek {
  label: string;
  pct: number;
}
export interface LineAbnormal {
  at: string;
  text: string;
}
export interface LineDataDto {
  lastLoggedAt?: string;
  bp: BpEntry[];
  fluid: FluidDay[];
  weight: WeightEntry[];
  temp: { at: string; c: number }[];
  adherence: AdherenceWeek[];
  missedDoses: number;
  abnormal: LineAbnormal[];
}
/** ตั้งค่าการแจ้งเตือนรายผู้ป่วย (มีค่าเริ่มต้นจากระบบ) */
export interface NotifySettingsDto {
  fluidTargetMl: number;
  medTimes: string[];
  fluidIsDefault: boolean;
  medTimesIsDefault: boolean;
}

// ===== Module: MRB (เคส MRB ร่วม — 1 เคสต่อคู่ผู้รับ–ผู้บริจาค) =====
export interface MrbParty {
  id: string;
  kind: PersonKind;
  prefix: string;
  firstName: string;
  lastName: string;
  hn: string;
  age: number;
  sex: Sex;
  bloodGroup: BloodGroup;
  rh: '+' | '-';
  /** ความสัมพันธ์กับผู้รับ (เฉพาะผู้บริจาค) */
  relation?: string;
}

export interface MrbCaseDto {
  id: string;
  /** ลำดับเคสของผู้รับ (เปิดเคสใหม่เมื่อเปลี่ยนผู้บริจาค) */
  no: number;
  recipient: MrbParty;
  /** ไม่มี = รอไตจากสภากาชาด */
  donor?: MrbParty;
  /** จำนวนเคส MRB ทั้งหมดของผู้รับรายนี้ (ประวัติ) */
  historyCount: number;
}

/** แถวข้อมูล [ป้าย, ค่า, หน่วย?] — ค่าว่าง = รอผลตรวจ */
export type MrbRow = [string, string, string?];
export interface MrbLabGroup {
  title: string;
  date?: string;
  rows: MrbRow[];
}

/** ข้อมูลสรุปก่อนเข้า MRB ของบุคคลหนึ่ง (ดึงจากลงทะเบียน · 1.1–1.5 · ผล Lab) */
export interface MrbPartySummary {
  party: MrbParty;
  regDate: string;
  general: {
    nationalId: string;
    birthDate: string;
    education: string;
    occupation: string;
    coverage: string;
    address: string;
    phone: string;
    income: string;
    expense: string;
    marital: string;
    children: string;
    siblings: string;
  };
  /** ผู้รับ: Cause of ESKD / Kidney biopsy / Comorbidity · ผู้บริจาค: Underlying disease / Comorbidity */
  history: MrbRow[];
  sensitization?: MrbRow[];
  meds: string[];
  rrt?: { prior: string; hd: string; since: string; access: string; rrf: string };
  pe: { bw: string; ht: string; bmi: string; bsa: string; bp: string; pr: string; heent: string; chest: string; heart: string; abdomen: string; extremities: string };
  labs: MrbLabGroup[];
  imaging: MrbRow[];
  consults: MrbRow[];
  vaccines: MrbRow[];
  scoring?: MrbRow[];
}

export interface MrbSummaryDto {
  recipient: MrbPartySummary;
  donor?: MrbPartySummary;
}
