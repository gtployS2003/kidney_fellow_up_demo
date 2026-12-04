import type { CSSProperties, ReactNode } from 'react';
import { ClipboardCheck, Info } from 'lucide-react';
import { FormShell } from '@/components/forms/FormShell';
import { Box, FSection, FormLoading, useFormRecord } from '@/components/forms/FormBits';
import { Field, Select, TextInput, Textarea } from '@/components/ui/Form';
import { Badge } from '@/components/ui/Badge';
import { Brand, Fld, Line, Opt, Page, PatientHead, R, TableHead, Title, VALUE, bt, cellPad, tbl } from '@/components/paper/Sheet';
import { cn, thaiDate } from '@/lib/format';
import { CONSULTS, FORM_META, PLAN_ITEMS, VACCINES, type PlanForm as F, type PlanPick } from './data';
import type { FormProps } from './types';

export function PlanForm({ rec, kind, done, onSaved, initialMode }: FormProps) {
  const { form: f, patch, save, info } = useFormRecord<F>(rec, kind, 'plan', done, onSaved);
  if (!f) return <FormLoading />;

  const setPlan = (k: string, p: Partial<PlanPick>) => patch({ plan: { ...f.plan, [k]: { ...f.plan[k], ...p } } });
  const setCon = (k: string, p: Partial<PlanPick>) => patch({ consults: { ...f.consults, [k]: { ...f.consults[k], ...p } } });

  /** 1 แถว = ติ๊กเลือกส่ง (+ เหตุผล for …) · ไม่มีสถานะผ่าน / ไม่ผ่าน */
  const row = (label: string, it: PlanPick, set: (p: Partial<PlanPick>) => void, opts: { forField?: boolean; disabled?: boolean } = {}) => (
    <div key={label} className={cn('flex min-h-[42px] items-center gap-2.5 border-t border-slate-100 px-3 py-2', opts.disabled && 'opacity-40')}>
      <Box checked={it.selected} size={18} onChange={(v) => !opts.disabled && set({ selected: v })} />
      <span className={cn('text-[13px]', it.selected ? 'font-semibold' : 'text-slate-500')}>{label}</span>
      {opts.forField && (
        <TextInput className="!h-8 flex-1 !text-[12.5px]" disabled={!it.selected} placeholder={it.selected ? 'for …' : ''} value={it.reason ?? ''} onChange={(e) => set({ reason: e.target.value })} />
      )}
      {opts.disabled && <span className="ml-auto text-xs text-slate-400">ไม่เกี่ยวข้อง</span>}
    </div>
  );

  const group = (title: string, children: ReactNode, cols = 1) => (
    <div className="overflow-hidden rounded-xl border border-slate-200">
      <div className="bg-slate-50 px-3 py-2 text-[13px] font-bold text-slate-600">{title}</div>
      <div className={cn(cols === 2 && 'grid md:grid-cols-2 md:[&>*:nth-child(odd)]:border-r md:[&>*:nth-child(odd)]:border-slate-100')}>{children}</div>
    </div>
  );

  const female = rec.sex === 'female';
  const title = `Naresuan University Hospital Kidney Transplantation ${kind === 'donor' ? 'Donor ' : ''}Registration Form`;
  const label = (x: string) => (x === 'CT angiography/ MRA of cerebral arteries' ? 'CT angiography / MRA of cerebral arteries' : x);
  const vac = (k: string) => f.vaccines[k] ?? { selected: false, detail: '' };
  const PV = 'PREVNAR13 → PNEUMOVAX 23';
  const [pv1, pv2] = (vac(PV).detail || '').split('→').map((x) => x.trim());
  const cell = (children: ReactNode, style?: CSSProperties, key?: string) => <div key={key} style={{ ...cellPad, ...bt, ...style }}>{children}</div>;
  const preview = (
    <Page gap={8}>
      <Brand />
      <Title>{title}</Title>
      <PatientHead date={thaiDate(f.date)} blood={rec.bloodGroup} first={`${rec.prefix}${rec.firstName}`} last={rec.lastName} age={rec.age} hn={rec.hn} ageWithHn />
      <div style={{ height: 2 }} />
      <div style={tbl}>
        <TableHead first>
          Summary: Potential kidney transplantation
          <Opt on={kind !== 'donor'} label="Recipient" />
          <Opt on={kind === 'donor'} label="Donor" />
        </TableHead>
        {cell(
          <>
            <div style={{ fontWeight: 500 }}>Medical Problems</div>
            <div style={{ color: VALUE, fontWeight: 500, minHeight: 50 }}>{f.medicalProblems}</div>
          </>,
          { paddingBottom: 8 },
        )}
        <TableHead>Plan for evaluation</TableHead>
        {cell(
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {PLAN_ITEMS.map(([a, b]) => (
              <div key={a} style={{ display: 'flex' }}>
                <Opt on={f.plan[a]?.selected} label={label(a)} w={335} />
                <Opt on={f.plan[b]?.selected} label={label(b)} />
              </div>
            ))}
          </div>,
          { padding: '7px 10px 8px' },
        )}
        <TableHead>Consultations</TableHead>
        {CONSULTS.map((c) =>
          cell(
            <R gap={6}>
              <Opt on={f.consults[c.key]?.selected} label={`${c.label}${c.forField ? ' for' : ''}`} />
              {c.forField && <Line value={f.consults[c.key]?.reason} grow />}
            </R>,
            { paddingTop: 4, paddingBottom: 4 },
            c.key,
          ),
        )}
        {cell(
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <R gap={0}>
              <span style={{ width: 124, flexShrink: 0, fontWeight: 500 }}>Vaccinations</span>
              <Opt on={vac('Influenza vaccine').selected} label="Influenza vaccine" w={236} />
              <span style={{ display: 'inline-flex', alignItems: 'flex-end', gap: 5, flex: 1 }}>
                <Opt on={vac('COVID vaccine').selected} label="COVID vaccine" />
                <Line value={vac('COVID vaccine').detail} grow />
              </span>
            </R>
            <R gap={0} style={{ paddingLeft: 124 }}>
              <span style={{ display: 'inline-flex', alignItems: 'flex-end', gap: 5, width: 236, flexShrink: 0, paddingRight: 10, boxSizing: 'border-box' }}>
                <Opt on={vac('HBV vaccines').selected} label="HBV vaccines" />
                <Line value={vac('HBV vaccines').detail} grow />
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'flex-end', gap: 5, flex: 1, minWidth: 0 }}>
                <Opt on={vac(PV).selected} label="PREVNAR13" />
                <Line value={pv1} w={48} />
                <span style={{ whiteSpace: 'nowrap' }}>then PNEUMOVAX 23</span>
                <Line value={pv2} grow />
              </span>
            </R>
            <R gap={0} style={{ paddingLeft: 124 }}>
              <Opt on={vac('Zostavax').selected} label="Zostavax" />
            </R>
          </div>,
          { padding: '7px 10px 8px' },
        )}
        {cell(
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontWeight: 500 }}>Request additional medical history</span>
            <R gap={6}>
              <Fld label="of" value={f.requestOf} grow />
            </R>
            <R gap={6}>
              <Fld label="From" value={f.requestFrom} after="hospital" grow />
            </R>
          </div>,
          { padding: '7px 10px 8px' },
        )}
        {cell(
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            <R gap={6}>
              <Fld label="Other" value={f.other} grow />
            </R>
            <R>
              <Line grow />
            </R>
          </div>,
          { padding: '7px 10px 10px' },
        )}
      </div>
      <R style={{ justifyContent: 'flex-end', paddingTop: 8 }}>
        <Fld label="Physician" value={f.physician} w={236} />
      </R>
    </Page>
  );

  return (
    <FormShell
      initialMode={initialMode}
      title={kind === 'donor' ? 'รายการรอส่งตรวจเพิ่มเติม' : FORM_META.plan.title}
      desc={`${kind === 'donor' ? '1.4 Evaluation ผู้บริจาค' : '1.5 Evaluation'} · Summary & plan · ติ๊กรายการส่งตรวจ / ส่ง consult แล้วปริ้น`}
      icon={ClipboardCheck}
      gradient={['#f59e0b', '#d97706']}
      patient={rec}
      date={f.date}
      onDate={(date) => patch({ date })}
      preview={preview}
      onSave={save}
      savedInfo={info}
      fileName={`${FORM_META.plan.fileName}-${rec.hn}`}
      previewNote="Preview แสดงเหมือนฟอร์มกระดาษ — ปริ้น / Export จากปุ่มด้านบน"
    >
      <FSection title="Summary">
        <div className="flex items-center gap-2.5 text-[13px]">
          <span className="font-medium text-slate-700">Potential kidney transplantation</span>
          <Badge label={kind === 'donor' ? 'Donor' : 'Recipient'} tone={{ fg: '#3730a3', bg: '#e0e7ff', dot: '#4f46e5' }} />
        </div>
        <Field label="Medical Problems">
          <Textarea rows={2} value={f.medicalProblems} onChange={(e) => patch({ medicalProblems: e.target.value })} />
        </Field>
      </FSection>

      <FSection title="รายการส่งตรวจ / ส่ง consult">
        <p className="flex items-center gap-2 rounded-[10px] border border-blue-200 bg-blue-50 px-3 py-2.5 text-[12.5px] text-blue-800">
          <Info className="h-4 w-4 shrink-0" />
          ติ๊กรายการที่{kind === 'donor' ? 'ผู้บริจาค' : 'ผู้ป่วย'}รายนี้ต้องส่งตรวจ / ส่ง consult แล้วบันทึกและปริ้น · ผล ผ่าน / ไม่ผ่าน แพทย์ตัดสินใน Pre-KT checklist
        </p>
        {group(
          'Plan for evaluation',
          PLAN_ITEMS.flat().map((k) => row(label(k), f.plan[k], (p) => setPlan(k, p), { disabled: k === 'Mammography' && !female })),
          2,
        )}
        {group(
          'Consultations',
          CONSULTS.map((c) => row(c.label, f.consults[c.key], (p) => setCon(c.key, p), { forField: c.forField, disabled: c.key === 'gyn' && !female })),
        )}
      </FSection>

      <FSection title="Vaccinations">
        {VACCINES.map((v) => (
          <div key={v} className="flex items-center gap-2.5">
            <Box checked={f.vaccines[v].selected} onChange={(sel) => patch({ vaccines: { ...f.vaccines, [v]: { ...f.vaccines[v], selected: sel } } })} size={18} />
            <span className={cn('w-[230px] text-[13px]', f.vaccines[v].selected ? 'font-semibold' : 'text-slate-400')}>{v}</span>
            <TextInput className="!h-8" placeholder="รายละเอียด / วันที่" value={f.vaccines[v].detail} onChange={(e) => patch({ vaccines: { ...f.vaccines, [v]: { ...f.vaccines[v], detail: e.target.value } } })} />
          </div>
        ))}
      </FSection>

      <FSection title="อื่น ๆ">
        <div className="grid gap-3.5 md:grid-cols-2">
          <Field label="Request additional medical history of">
            <TextInput value={f.requestOf} onChange={(e) => patch({ requestOf: e.target.value })} />
          </Field>
          <Field label="From … hospital">
            <TextInput value={f.requestFrom} onChange={(e) => patch({ requestFrom: e.target.value })} />
          </Field>
        </div>
        <Field label="Other">
          <TextInput value={f.other} onChange={(e) => patch({ other: e.target.value })} />
        </Field>
        <Field label="Physician" className="md:w-1/2">
          <Select value={f.physician} onChange={(e) => patch({ physician: e.target.value })}>
            <option>นพ.สมเกียรติ วงศ์ไทย</option>
            <option>พญ.อรุณี ใจดี</option>
          </Select>
        </Field>
      </FSection>
    </FormShell>
  );
}
