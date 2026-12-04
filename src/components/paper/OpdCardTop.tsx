import type { ReactNode } from 'react';
import { FilePen, HeartPulse, UserRound, type LucideIcon } from 'lucide-react';
import type { PersonRef, RegistrationInfo } from '@/types';
import type { OpdCardVisit } from '@/services/api/imedApi';
import type { OpdHx } from '@/services/api/opdNoteApi';
import { cn, fullName, thaiDate } from '@/lib/format';

/**
 * OPD card (หน้าจอ) — ส่วนบน 3 ส่วน: ข้อมูลผู้ป่วย · Nurse note · ข้อมูลการปลูกถ่ายไต
 * โทนเดียวกับระบบ (การ์ดขาว · ไทล์ไอคอน · ป้ายแหล่งข้อมูล) · กระดาษ/Word ยังเป็นตารางตามต้นฉบับ (OpdCardSheet)
 * ทุกชิ้นประกาศระดับโมดูล — ถ้าประกาศในฟังก์ชัน React ช่องพิมพ์จะหลุดโฟกัส
 */

/** Social history จากแบบฟอร์มลงทะเบียน: สถานภาพ · อาชีพ · การศึกษา */
export function socialOf(reg?: RegistrationInfo | null): string {
  if (!reg) return '';
  const job = reg.occupation === 'อื่นๆ' ? reg.occupationOther || 'อื่นๆ' : reg.occupation;
  return [reg.maritalStatus, job && `อาชีพ ${job}`, reg.education && `การศึกษา ${reg.education}`].filter(Boolean).join(' · ');
}

/** หัวส่วน: ไทล์ไอคอน + ชื่อ (ไม่แสดงแหล่งข้อมูล) · extra = ต่อท้ายชื่อ · right = ชิดขวา */
export function SecHead({ icon: Icon, tile, title, extra, right, small }: { icon: LucideIcon; tile: string; title: string; extra?: ReactNode; right?: ReactNode; small?: boolean }) {
  return (
    <div className={cn('flex items-center', small ? 'mb-2 gap-2' : 'mb-3 gap-2.5')}>
      <span className={cn('flex shrink-0 items-center justify-center', small ? 'h-6 w-6 rounded-[7px]' : 'h-[30px] w-[30px] rounded-[9px]', tile)}>
        <Icon className={small ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
      </span>
      <span className={cn('whitespace-nowrap font-bold text-slate-900', small ? 'text-[13.5px]' : 'text-[14.5px]')}>{title}</span>
      {extra}
      {right && <span className="ml-auto flex items-center gap-2">{right}</span>}
    </div>
  );
}
/** ช่องติ๊ก · round = ปุ่มเลือก 1 ตัว (radio) */
export function Tick({ on, onClick, children, round, small }: { on: boolean; onClick?: () => void; children: ReactNode; round?: boolean; small?: boolean }) {
  return (
    <button type="button" disabled={!onClick} onClick={onClick} className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-md py-0.5 pr-1 text-left disabled:cursor-default', small ? 'text-[12.5px]' : 'text-[13.5px]', on ? 'font-semibold text-slate-900' : 'text-slate-600', onClick && 'hover:bg-slate-50')}>
      <span className={cn('flex h-[15px] w-[15px] shrink-0 items-center justify-center border', round ? 'rounded-full' : 'rounded-[4px]', on ? (round ? 'border-[4.5px] border-blue-600 bg-white' : 'border-blue-600 bg-blue-600') : 'border-slate-300 bg-white')}>
        {on && !round && (
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 6 9 17l-5-5" />
          </svg>
        )}
      </span>
      {children}
    </button>
  );
}
/** list = id ของ <datalist> (มีรายการให้เลือก แต่พิมพ์เองได้) */
export function Inp({ value, onChange, w, placeholder, list, autoFocus }: { value: string; onChange?: (s: string) => void; w?: number; placeholder?: string; list?: string; autoFocus?: boolean }) {
  if (!onChange) return <span className={cn('font-semibold', value ? 'text-slate-900' : 'text-slate-300')}>{value || '—'}</span>;
  return (
    <input
      value={value}
      placeholder={placeholder}
      list={list}
      autoFocus={autoFocus}
      onChange={(e) => onChange(e.target.value)}
      style={{ width: w }}
      className={cn('h-7 min-w-0 rounded-lg border border-slate-300 bg-white px-2 text-[13.5px] font-semibold text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100', !w && 'flex-1')}
    />
  );
}
/** แถว ป้าย | เนื้อหา (เส้นประคั่น) */
function Row({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="grid min-h-[34px] grid-cols-[112px_1fr] items-center gap-2 border-b border-dashed border-slate-200 py-1 last:border-b-0">
      <span className="text-[13px] text-slate-500">{label}</span>
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">{children}</div>
    </div>
  );
}
export function Pill({ tone, children }: { tone: 'red' | 'green' | 'violet' | 'slate'; children: ReactNode }) {
  const c = { red: 'bg-red-100 text-red-700', green: 'bg-emerald-50 text-emerald-700', violet: 'bg-violet-50 text-violet-700', slate: 'bg-slate-100 text-slate-600' }[tone];
  return <span className={cn('inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold', c)}>{children}</span>;
}
function IdItem({ label, children, grow }: { label: string; children: ReactNode; grow?: boolean }) {
  return (
    <div className={cn('flex min-w-0 flex-col', grow && 'flex-1')}>
      <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</span>
      <span className="whitespace-nowrap text-[14px] font-semibold text-slate-900">{children}</span>
    </div>
  );
}
function KtItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-[34px] items-center gap-2 border-b border-dashed border-slate-200 py-1">
      <span className="w-[136px] shrink-0 whitespace-nowrap text-[13px] text-slate-500">{label}</span>
      <span className="min-w-0 text-[13.5px] font-semibold text-slate-900">{children}</span>
    </div>
  );
}
const dash = <span className="font-semibold text-slate-300">—</span>;

export interface OpdTopProps {
  p: PersonRef;
  v: OpdCardVisit;
  hx: OpdHx;
  nurse: { cc: string; pi: string };
  social: string;
  setHx?: (patch: Partial<OpdHx>) => void;
  setNurse?: (patch: Partial<{ cc: string; pi: string }>) => void;
}

export function OpdCardTop({ p, v, hx, nurse, social, setHx, setNurse }: OpdTopProps) {
  const female = p.sex === 'female';
  /** ติ๊กเลือก 1 ตัวต่อกลุ่ม · กดตัวเดิมซ้ำ = ยกเลิก */
  const pick = (k: 'menses' | 'alcohol' | 'smoking' | 'vaccine', val: string) => (setHx ? () => setHx({ [k]: hx[k] === val ? '' : val } as unknown as Partial<OpdHx>) : undefined);
  const txt = (k: 'lmp' | 'alcoholAmt' | 'smokingAmt' | 'comorbid' | 'covidLast') => (setHx ? (s: string) => setHx({ [k]: s } as unknown as Partial<OpdHx>) : undefined);
  const { kt } = v;
  const hasKt = !!kt.ktDate;

  return (
    <div className="overflow-hidden rounded-[14px] border border-slate-200 bg-white">
      {/* 1 ข้อมูลผู้ป่วย */}
      <section className="p-4">
        <SecHead icon={UserRound} tile="bg-indigo-50 text-indigo-600" title="ข้อมูลผู้ป่วย" />
        <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-[10px] bg-slate-50 px-4 py-2.5">
          <div className="flex min-w-[220px] flex-1 flex-col">
            <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">ชื่อ-สกุล</span>
            <span className="text-[19px] font-bold leading-tight text-slate-900">{fullName(p)}</span>
          </div>
          <IdItem label="HN">{p.hn}</IdItem>
          <IdItem label="VN">{v.vn}</IdItem>
          <IdItem label="เพศ">{female ? 'หญิง' : 'ชาย'}</IdItem>
          <IdItem label="อายุ">{p.age} ปี</IdItem>
          <div className="flex flex-col">
            <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">แพ้ยา</span>
            {v.hx.allergy ? <Pill tone="red">⚠ {v.hx.allergy}</Pill> : <Pill tone="green">ไม่แพ้ยา</Pill>}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-8">
          <div>
            <Row label="ประจำเดือน">
              {female ? (
                <>
                  <Tick on={hx.menses === 'ปกติ'} onClick={pick('menses', 'ปกติ')}>ปกติ</Tick>
                  <Tick on={hx.menses === 'ผิดปกติ'} onClick={pick('menses', 'ผิดปกติ')}>ผิดปกติ</Tick>
                  <Tick on={hx.menses === 'หมดประจำเดือน'} onClick={pick('menses', 'หมดประจำเดือน')}>หมดประจำเดือน</Tick>
                  {hx.menses !== 'หมดประจำเดือน' && (
                    <span className="flex items-center gap-1.5 text-[13px] text-slate-500">
                      LMP <Inp value={hx.lmp} onChange={txt('lmp')} w={110} placeholder="วันที่" />
                    </span>
                  )}
                </>
              ) : (
                <span className="text-[13px] text-slate-400">ไม่เกี่ยวข้อง (ชาย)</span>
              )}
            </Row>
            <Row label="ดื่มเหล้า">
              <Tick on={hx.alcohol === 'ไม่ดื่ม'} onClick={pick('alcohol', 'ไม่ดื่ม')}>ไม่ดื่ม</Tick>
              <Tick on={hx.alcohol === 'ดื่ม'} onClick={pick('alcohol', 'ดื่ม')}>ดื่ม</Tick>
              {hx.alcohol === 'ดื่ม' && <Inp value={hx.alcoholAmt} onChange={txt('alcoholAmt')} placeholder="ปริมาณ / ความถี่" />}
            </Row>
            <Row label="สูบบุหรี่">
              <Tick on={hx.smoking === 'ไม่สูบ'} onClick={pick('smoking', 'ไม่สูบ')}>ไม่สูบ</Tick>
              <Tick on={hx.smoking === 'สูบ'} onClick={pick('smoking', 'สูบ')}>สูบ</Tick>
              <Tick on={hx.smoking === 'เลิกสูบแล้ว'} onClick={pick('smoking', 'เลิกสูบแล้ว')}>เลิกสูบแล้ว</Tick>
              {(hx.smoking === 'สูบ' || hx.smoking === 'เลิกสูบแล้ว') && <Inp value={hx.smokingAmt} onChange={txt('smokingAmt')} placeholder={hx.smoking === 'สูบ' ? 'มวน/วัน' : 'เลิกมานาน'} />}
            </Row>
            <Row label="โรคประจำตัว">
              <Inp value={hx.comorbid} onChange={txt('comorbid')} placeholder="เช่น HT, DM, DLP" />
            </Row>
          </div>
          <div>
            <Row label="Social history">
              {social ? <span className="text-[13.5px] font-semibold text-slate-900">{social}</span> : <span className="text-[13px] text-slate-400">N/A.</span>}
            </Row>
            <Row label="วัคซีน">
              <Tick on={hx.vaccine === 'ครบ'} onClick={pick('vaccine', 'ครบ')}>ครบ</Tick>
              <Tick on={hx.vaccine === 'ไม่ครบ'} onClick={pick('vaccine', 'ไม่ครบ')}>ไม่ครบ</Tick>
            </Row>
            <Row label="วัคซีนโควิด">
              <Tick on={hx.covidDoses === 0} onClick={setHx ? () => setHx({ covidDoses: hx.covidDoses === 0 ? -1 : 0 }) : undefined}>ไม่ได้รับ</Tick>
              {[1, 2, 3, 4].map((k) => (
                <Tick key={k} on={hx.covidDoses === k} onClick={setHx ? () => setHx({ covidDoses: hx.covidDoses === k ? -1 : k }) : undefined}>
                  {k}
                </Tick>
              ))}
              {hx.covidDoses > 0 && (
                <span className="flex items-center gap-1.5 text-[13px] text-slate-500">
                  เข็มสุดท้าย <Inp value={hx.covidLast} onChange={txt('covidLast')} w={100} placeholder="เดือน ปี" />
                </span>
              )}
            </Row>
            <Row label="สิทธิการรักษา">{v.hx.coverage ? <Pill tone="violet">{v.hx.coverage}</Pill> : dash}</Row>
          </div>
        </div>
      </section>

      {/* 2 Nurse note */}
      <section className="border-t border-slate-200 p-4">
        <SecHead icon={FilePen} tile="bg-amber-50 text-amber-700" title="Nurse note" />
        <div className="grid grid-cols-[112px_1fr] items-start gap-x-2 gap-y-2">
          <span className="pt-1.5 text-[13px] font-semibold text-slate-600">CC</span>
          {setNurse ? (
            <input value={nurse.cc} onChange={(e) => setNurse({ cc: e.target.value })} placeholder="อาการสำคัญที่มา" className="h-9 rounded-[10px] border border-slate-300 bg-white px-3 text-[13.5px] text-slate-900 outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
          ) : (
            <span className="pt-1.5 text-[13.5px] font-semibold text-slate-900">{nurse.cc || '—'}</span>
          )}
          <span className="pt-1.5 text-[13px] font-semibold text-slate-600">PI</span>
          {setNurse ? (
            <textarea value={nurse.pi} onChange={(e) => setNurse({ pi: e.target.value })} rows={2} placeholder="ประวัติปัจจุบัน" className="resize-y rounded-[10px] border border-slate-300 bg-white px-3 py-1.5 text-[13.5px] leading-6 text-slate-900 outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
          ) : (
            <span className="whitespace-pre-wrap pt-1.5 text-[13.5px] font-semibold text-slate-900">{nurse.pi || '—'}</span>
          )}
        </div>
      </section>

      {/* 3 ข้อมูลการปลูกถ่ายไต */}
      <section className="border-t border-slate-200 p-4">
        <SecHead icon={HeartPulse} tile="bg-rose-50 text-rose-600" title="ข้อมูลการปลูกถ่ายไต" />
        <div className="mb-2 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-[10px] bg-slate-50 px-4 py-2.5">
          <IdItem label="Status">{hasKt ? (kt.deceased ? 'Deceased donor KT' : `Living donor KT${kt.donorFrom ? ` from ${kt.donorFrom}` : ''}`) : dash}</IdItem>
          <IdItem label="KT date">{hasKt ? thaiDate(kt.ktDate) : dash}</IdItem>
          <IdItem label="โรงพยาบาล">{kt.hospital ? (kt.hospital === 'NUH' ? 'NUH' : `other · ${kt.hospital}`) : dash}</IdItem>
        </div>
        <div className="grid grid-cols-3 gap-x-6">
          <KtItem label="HLA MM A-B-DR-DQ">{kt.hlaMm || dash}</KtItem>
          <KtItem label="PRA">{kt.pra || dash}</KtItem>
          <KtItem label="pre KT DSA">{kt.preDsa ? <span className={/positive/i.test(kt.preDsa) ? 'text-red-700' : undefined}>{kt.preDsa}</span> : dash}</KtItem>
          <KtItem label="CDC crossmatch">{kt.xm ? <Pill tone={/neg/i.test(kt.xm) ? 'green' : 'red'}>{kt.xm}</Pill> : dash}</KtItem>
          <KtItem label="ABOi">{kt.abo || dash}</KtItem>
          <KtItem label="Previous KT">{hasKt ? (kt.prevKt ? <Pill tone="red">มี</Pill> : 'ไม่มี') : dash}</KtItem>
          <KtItem label="CMV IgG D/R">{kt.cmv || dash}</KtItem>
        </div>
      </section>
    </div>
  );
}
