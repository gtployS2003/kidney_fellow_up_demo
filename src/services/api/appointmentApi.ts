import type { AppointmentCreateDto, AppointmentDto, DoseLogDayDto, DrugLevelDto, LabHistoryDto, LabResultDto, PersonKind } from '@/types';
import { addManual, appointmentsInRange, labFor, peopleForPicker, removeManual, updateManual } from '@/mocks/appointments';
import { doseLogFor, drugLevelFor, labHistoryFor } from '@/mocks/labs';
import { STATUS_META } from '@/lib/status';
import { recipientsDb } from '@/mocks/recipients';
import { donorsDb } from '@/mocks/donors';
import { USE_MOCK, http, imedDelay, mockDelay, toQuery } from './client';

/** module “Appointments” ฝั่ง backend: /api/appointments (นัด KT clinic จาก iMed + นัดที่สร้างในระบบ) */
export const appointmentApi = {
  async range(from: string, to: string, personId?: string): Promise<AppointmentDto[]> {
    if (!USE_MOCK) return http(`/appointments${toQuery({ from, to, personId })}`);
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('demoError') === 'imed') {
      await mockDelay(null, 500);
      throw new Error('IMED-504');
    }
    const rows = appointmentsInRange(from, to);
    return imedDelay(personId ? rows.filter((r) => r.personId === personId) : rows);
  },

  async create(dto: AppointmentCreateDto): Promise<AppointmentDto> {
    if (!USE_MOCK) return http('/appointments', { method: 'POST', body: JSON.stringify(dto) });
    const p = dto.personKind === 'recipient' ? recipientsDb.find((r) => r.id === dto.personId) : donorsDb.find((d) => d.id === dto.personId);
    const a: AppointmentDto = {
      id: `m-${Date.now()}`,
      date: dto.date,
      time: dto.time,
      personKind: dto.personKind,
      personId: dto.personId,
      name: p ? `${p.prefix}${p.firstName} ${p.lastName}` : '—',
      hn: p?.hn ?? '',
      stage: p ? STATUS_META[p.status].label : '',
      type: dto.type,
      room: dto.room,
      doctor: dto.doctor,
      note: dto.note,
      resultStatus: 'none',
      source: 'manual',
    };
    addManual(a);
    return mockDelay(a, 400);
  },

  async update(a: AppointmentDto): Promise<AppointmentDto> {
    if (!USE_MOCK) return http(`/appointments/${a.id}`, { method: 'PUT', body: JSON.stringify(a) });
    updateManual(a);
    return mockDelay(a, 300);
  },

  async remove(id: string): Promise<void> {
    if (!USE_MOCK) return http(`/appointments/${id}`, { method: 'DELETE' });
    removeManual(id);
    return mockDelay(undefined, 300);
  },

  /** ผู้ป่วยที่ลงทะเบียนแล้ว (ผู้รับ + ผู้บริจาคมีชีวิต) สำหรับช่องค้นหาตอนสร้างนัด */
  async people(): Promise<ReturnType<typeof peopleForPicker>> {
    if (!USE_MOCK) return http('/appointments/people');
    return mockDelay(peopleForPicker(), 150);
  },
};

/** ช่วงย้อนหลังสูงสุดของกราฟแนวโน้มผลแล็บ (เดือน) */
export const HISTORY_MONTHS = 6;
/** ตัดผลแล็บให้เหลือเฉพาะ n เดือนล่าสุด (mock — ของจริง backend ส่งมาแค่ช่วงนี้) */
function lastMonths(h: LabHistoryDto, months: number): LabHistoryDto {
  const end = new Date((h.dates[h.dates.length - 1] ?? new Date().toISOString().slice(0, 10)) + 'T00:00:00');
  end.setMonth(end.getMonth() - months);
  const from = end.toISOString().slice(0, 10);
  const keep = h.dates.map((d, i) => [d, i] as const).filter(([d]) => d >= from).map(([, i]) => i);
  return { ...h, dates: keep.map((i) => h.dates[i]), series: h.series.map((s) => ({ ...s, values: keep.map((i) => s.values[i]) })) };
}

/** ผลแล็บจาก iMed: /api/{recipients|donors}/{id}/labs?date= */
export const labApi = {
  async latest(kind: PersonKind, id: string, date?: string): Promise<LabResultDto> {
    if (!USE_MOCK) return http(`/${kind === 'recipient' ? 'recipients' : 'donors'}/${id}/labs${toQuery({ date })}`);
    return imedDelay(labFor(kind, id, date));
  },
  /**
   * ผลแล็บย้อนหลัง (สำหรับกราฟแนวโน้ม): /api/{kind}/{id}/labs/history?months=6
   * ดึงจาก iMed ย้อนหลังไม่เกิน 6 เดือน (มากกว่านี้เสี่ยงทำให้ iMed มี traffic สูง)
   */
  async history(kind: PersonKind, id: string): Promise<LabHistoryDto> {
    if (!USE_MOCK) return http(`/${kind === 'recipient' ? 'recipients' : 'donors'}/${id}/labs/history${toQuery({ months: String(HISTORY_MONTHS) })}`);
    return imedDelay(lastMonths(labHistoryFor(kind, id), HISTORY_MONTHS));
  },
};

/** ระดับยาที่ต้องตรวจ + ขนาดยา + การกินยาจาก LINE: /api/{recipients|donors}/{id}/drug-levels (null = ไม่มี/ยังไม่ผ่าตัด) */
export const drugApi = {
  async levels(id: string, kind: PersonKind = 'recipient'): Promise<DrugLevelDto | null> {
    if (!USE_MOCK) return http(`/${kind === 'recipient' ? 'recipients' : 'donors'}/${id}/drug-levels`);
    return imedDelay(kind === 'recipient' ? drugLevelFor(id) : null);
  },
  /** บันทึกการกินยาจาก LINE รายวัน: /api/{kind}/{id}/dose-log?days= */
  async doseLog(kind: PersonKind, id: string, days: number): Promise<DoseLogDayDto[]> {
    if (!USE_MOCK) return http(`/${kind === 'recipient' ? 'recipients' : 'donors'}/${id}/dose-log?days=${days}`);
    return mockDelay(kind === 'recipient' ? doseLogFor(id, days) : [], 200);
  },
};
