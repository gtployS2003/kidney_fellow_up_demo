import { useState } from 'react';
import { Activity, AlertTriangle, Pill, Stethoscope } from 'lucide-react';
import type { PersonKind, PersonRef } from '@/types';
import type { OpdVisits } from '@/services/api/postopApi';
import { imedApi, type ImedComplication, type ImedMedAdjust } from '@/services/api/imedApi';
import { FormShell } from '@/components/forms/FormShell';
import { FormLoading } from '@/components/forms/FormBits';
import { ImedLoading } from '@/components/ui/ImedLoading';
import { A4Page, LogoBox, Row, tableStyle, td, th } from '@/components/paper/Paper';
import { useAsync } from '@/hooks/useAsync';
import { cn, fullName, thaiDate } from '@/lib/format';
import { SubNav, usePostop } from './common';
import { ImedNotice, VCard } from './opdBits';
import { OpdCard } from './OpdCard';
import { FollowupRounds } from './FollowupRounds';

/**
 * ติดตาม OPD — ข้อมูลดึงจาก iMed (แพทย์/พยาบาลบันทึกใน iMed ตามปกติ) · OPD card KT มีบางส่วนกรอกในระบบ KT (ดู OpdCard.tsx)
 * 1 OPD card KT (ผู้รับ) / บันทึกการตรวจ OPD (ผู้บริจาค) · 2 ยากดภูมิ / การปรับยา · 3 ภาวะแทรกซ้อน / Admit ซ้ำ
 */
interface P {
  person: PersonRef;
  kind: PersonKind;
  filled: boolean;
}

function Head({ person, title }: { person: PersonRef; title: string }) {
  return (
    <>
      <Row gap={14} style={{ alignItems: 'center' }}>
        <LogoBox />
        <div style={{ fontSize: 15, fontWeight: 600 }}>{title}</div>
      </Row>
      <div>
        {fullName(person)} · HN {person.hn} · อายุ {person.age} ปี
      </div>
    </>
  );
}

export function OpdPanel({ person, kind, filled }: P) {
  const [sel, setSel] = useState('visits');
  const items = [
    kind === 'recipient'
      ? { key: 'visits', num: '1', title: 'OPD card KT', sub: 'ข้อมูลจาก iMed + แพทย์/พยาบาลกรอก', icon: Activity, tint: '#dbeafe', fg: '#2563eb', done: filled }
      : { key: 'visits', num: '1', title: 'บันทึกการตรวจ OPD', sub: 'ดูอย่างเดียว · ข้อมูลจาก iMed', icon: Stethoscope, tint: '#dbeafe', fg: '#2563eb', done: filled },
    { key: 'meds', num: '2', title: kind === 'donor' ? 'ยา / การปรับยา' : 'ยากดภูมิ / การปรับยา', sub: 'ประวัติการปรับยา · จาก iMed', icon: Pill, tint: '#fce7f3', fg: '#be185d', done: filled },
    { key: 'comp', num: '3', title: 'ภาวะแทรกซ้อน / Admit ซ้ำ', sub: 'Rejection, ติดเชื้อ · จาก iMed', icon: AlertTriangle, tint: '#ffedd5', fg: '#c2410c', done: filled },
  ];
  return (
    <>
      <FollowupRounds person={person} kind={kind} />
      <SubNav items={items} sel={sel} onSel={setSel}>
        {sel === 'visits' && (kind === 'recipient' ? <OpdCard person={person} /> : <DonorVisits person={person} kind={kind} filled={filled} />)}
        {sel === 'meds' && <MedsAdj person={person} kind={kind} filled={filled} />}
        {sel === 'comp' && <Comps person={person} kind={kind} filled={filled} />}
      </SubNav>
    </>
  );
}

function DonorVisits({ person, kind, filled }: P) {
  const { data: f } = usePostop<OpdVisits>(kind, person, 'opdVisits', filled);
  if (!f) return <FormLoading />;
  const cols = ['ครั้งที่', 'วันที่', 'POD', 'BW', 'BP', 'Urine', 'Cr', 'K', 'การประเมิน / แผน'];
  const row = (x: OpdVisits['visits'][number], i: number) => [String(i + 1), thaiDate(x.date), x.pod, x.weight, x.bp, x.urine, x.cr, x.k, [x.assessment, x.plan].filter(Boolean).join(' · ')];
  return (
    <FormShell
      readOnly
      title="บันทึกการตรวจ OPD"
      desc="1 ติดตาม OPD · ดูอย่างเดียว · ข้อมูลจาก iMed"
      icon={Stethoscope}
      gradient={['#3b82f6', '#2563eb']}
      patient={person}
      dateLabel="ข้อมูล ณ วันที่"
      date={f.date}
      fileName={`KT-opd-visits-${person.hn}`}
      notice={<ImedNotice />}
      preview={
        <A4Page>
          <Head person={person} title="บันทึกการตรวจติดตาม OPD" />
          <table style={{ ...tableStyle, fontSize: 11.5 }}>
            <thead>
              <tr>
                {cols.map((h) => (
                  <th key={h} style={th}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {f.visits.map((x, i) => (
                <tr key={i}>
                  {row(x, i).map((c, j) => (
                    <td key={j} style={{ ...td, textAlign: j === 0 ? 'center' : undefined }}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </A4Page>
      }
    >
      <ViewTable title="การตรวจ OPD (จาก iMed)" cols={cols} rows={f.visits.map(row)} empty="ยังไม่มีข้อมูลการตรวจ OPD ใน iMed" />
    </FormShell>
  );
}

/** ตารางดูอย่างเดียว */
function ViewTable({ title, cols, rows, empty }: { title: string; cols: string[]; rows: string[][]; empty: string }) {
  return (
    <VCard>
      <div className="overflow-x-auto rounded-[10px] border border-slate-200">
        <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-[12.5px] font-bold text-slate-900">{title}</div>
        {rows.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-slate-400">{empty}</p>
        ) : (
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="text-left text-[11.5px] text-slate-500">
                {cols.map((c) => (
                  <th key={c} className="px-3 py-1.5 font-medium">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-t border-slate-100">
                  {r.map((c, j) => (
                    <td key={j} className={cn('px-3 py-1.5', j === 0 ? 'text-slate-600' : 'font-semibold text-slate-900')}>
                      {c || '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </VCard>
  );
}

function paperTable(person: PersonRef, title: string, cols: string[], rows: string[][]) {
  return (
    <A4Page>
      <Head person={person} title={title} />
      <table style={tableStyle}>
        <thead>
          <tr>
            {cols.map((h) => (
              <th key={h} style={th}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} style={td}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </A4Page>
  );
}

// ================= 2 ยากดภูมิ / การปรับยา (ดูอย่างเดียว) =================
function MedsAdj({ person, kind, filled }: P) {
  const { data } = useAsync<ImedMedAdjust[]>(() => imedApi.medAdjust(kind, person, filled), [person.id, kind]);
  if (!data) return <ImedLoading what="ประวัติการปรับยา" api="GetDrugHD" />;
  const title = kind === 'donor' ? 'ยา / การปรับยา' : 'ยากดภูมิ / การปรับยา';
  const cols = ['วันที่', 'ยา', 'เดิม', 'ใหม่', 'เหตุผล'];
  const rows = data.map((r) => [thaiDate(r.date), r.drug, r.from, r.to, r.reason]);
  return (
    <FormShell readOnly title={title} desc="2 ติดตาม OPD · ดูอย่างเดียว · ประวัติการปรับยาจากใบสั่งยา iMed" icon={Pill} gradient={['#ec4899', '#be185d']} patient={person} dateLabel="ข้อมูล ณ วันที่" date={new Date().toISOString().slice(0, 10)} fileName={`KT-med-adjust-${person.hn}`} notice={<ImedNotice />} preview={paperTable(person, 'ประวัติการปรับยา', cols, rows)}>
      <ViewTable title="ประวัติการปรับยา (จากใบสั่งยา iMed)" cols={cols} rows={rows} empty="ยังไม่มีการปรับยา" />
    </FormShell>
  );
}

// ================= 3 ภาวะแทรกซ้อน / Admit ซ้ำ (ดูอย่างเดียว) =================
function Comps({ person, kind, filled }: P) {
  const { data } = useAsync<ImedComplication[]>(() => imedApi.complications(kind, person, filled), [person.id, kind]);
  if (!data) return <ImedLoading what="ภาวะแทรกซ้อน / Admit" api="GetListVisitHD" />;
  const cols = ['วันที่', 'ประเภท', 'รายละเอียด', 'Admit'];
  const rows = data.map((r) => [thaiDate(r.date), r.type, r.detail, r.admit]);
  return (
    <FormShell readOnly title="ภาวะแทรกซ้อน / Admit ซ้ำ" desc="3 ติดตาม OPD · ดูอย่างเดียว · ข้อมูลจาก iMed" icon={AlertTriangle} gradient={['#f97316', '#c2410c']} patient={person} dateLabel="ข้อมูล ณ วันที่" date={new Date().toISOString().slice(0, 10)} fileName={`KT-complications-${person.hn}`} notice={<ImedNotice />} preview={paperTable(person, 'ภาวะแทรกซ้อน / Admit ซ้ำ', cols, rows)}>
      <ViewTable title="ภาวะแทรกซ้อน / Admit ซ้ำ (จาก iMed)" cols={cols} rows={rows} empty="ไม่มีภาวะแทรกซ้อน" />
    </FormShell>
  );
}
