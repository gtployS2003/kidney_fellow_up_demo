import type { CSSProperties, ReactNode } from 'react';
import type { PersonRef } from '@/types';
import type { OpdCardVisit, OpdLabRow } from '@/services/api/imedApi';
import { ADVICE, APPT_DRUGS, APPT_LABS, type OpdNote } from '@/services/api/opdNoteApi';
import { fullName, thaiDate } from '@/lib/format';
import * as calc from '@/lib/opdCalc';
import { Brand, Fld, Line, MUTE, Opt, Page, R, RULE, VALUE } from './Sheet';

/**
 * OPD card Kidney Transplantation (Nephro) — 2 หน้า A4 เรียงตามแบบฟอร์ม Word ของหน้างาน
 * หน้า 1: หัว · ประวัติ · Nurse note · Status KT · Vital/Cr-eGFR/Clinical/PE/Pharm · Lab
 * หน้า 2: ยา · การรักษาเพิ่มเติม · Summary/Last investigations · นัดติดตามอาการ · คำแนะนำ · Additional treatment
 * ใช้สำหรับ Preview / พิมพ์ / Export
 */
const B = `1px solid ${RULE}`;
const LIGHT = '1px solid #cbd5e1';
const SM: CSSProperties = { fontSize: 11.5, lineHeight: 1.35 };
const XS: CSSProperties = { fontSize: 10.5, lineHeight: 1.3 };

const Box = ({ children, style }: { children: ReactNode; style?: CSSProperties }) => <div style={{ border: B, padding: '6px 9px', display: 'flex', flexDirection: 'column', gap: 5, ...style }}>{children}</div>;
/** แถวคอลัมน์ในกรอบ (เส้นแบ่งแนวตั้ง) · widths = สัดส่วน flex */
function Grid({ children, top, widths }: { children: ReactNode[]; top?: boolean; widths?: number[] }) {
  return (
    <div style={{ display: 'flex', border: B, borderTop: top ? 'none' : B }}>
      {children.map((c, i) => (
        <div key={i} style={{ flex: widths?.[i] ?? 1, minWidth: 0, padding: '5px 7px', borderLeft: i ? LIGHT : undefined, display: 'flex', flexDirection: 'column', gap: 1 }}>
          {c}
        </div>
      ))}
    </div>
  );
}
const ColTitle = ({ children }: { children: ReactNode }) => <div style={{ fontSize: 12, fontWeight: 700, color: '#111827', borderBottom: LIGHT, paddingBottom: 2, marginBottom: 2 }}>{children}</div>;
/** ป้าย | ค่า (เส้นประ) | หน่วย */
function M({ label, value, unit, lw, chk, xs }: { label: ReactNode; value?: string; unit?: string; lw: number; chk?: boolean; xs?: boolean }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, minHeight: xs ? 14 : 15, ...(xs ? XS : SM) }}>
      {chk !== undefined && <Opt on={chk} label="" style={{ gap: 0 }} />}
      <span style={{ width: lw, flexShrink: 0 }}>{label}</span>
      <span style={{ flex: 1, minWidth: 0, borderBottom: '1px dotted #9ca3af', padding: '0 2px', color: VALUE, fontWeight: 500, minHeight: 14 }}>{value || ' '}</span>
      {unit !== undefined && <span style={{ ...XS, fontSize: xs ? 9.5 : 10.5, color: '#6b7280', minWidth: xs ? 20 : 24, whiteSpace: 'nowrap' }}>{unit}</span>}
    </div>
  );
}
const NoteLine = ({ children }: { children?: ReactNode }) => <div style={{ borderBottom: '1px dotted #9ca3af', minHeight: 16, color: VALUE, fontWeight: 500, ...SM, whiteSpace: 'pre-wrap' }}>{children ?? ' '}</div>;
/** ข้อความหลายบรรทัด + เส้นว่างให้ครบ min บรรทัด */
function Lines({ text, min }: { text?: string; min: number }) {
  const ls = (text ?? '').split('\n').filter(Boolean);
  return (
    <>
      {[...ls, ...Array(Math.max(0, min - ls.length)).fill('')].map((t, i) => (
        <NoteLine key={i}>{t || undefined}</NoteLine>
      ))}
    </>
  );
}
/** วันที่ผลแบบสั้น (วัน/เดือน) ต่อท้ายค่า — ใช้กับผลที่ไม่ได้ตรวจวันเดียวกับ VN นี้ */
const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const labRows = (r: OpdLabRow[], lw: number) => r.map(([l, v, u, d]) => <M key={l} xs label={l} value={v && d ? `${v} · ${dm(d)}` : v} unit={u} lw={lw} />);

function Head({ p, v }: { p: PersonRef; v: OpdCardVisit }) {
  const h = v.hx;
  const female = p.sex === 'female';
  return (
    <>
      <Brand />
      <R style={{ justifyContent: 'space-between' }}>
        <span>
          <span style={{ fontSize: 16, fontWeight: 700 }}>OPD card Kidney Transplantation </span>
          <span style={{ color: MUTE }}>(Nephro)</span>
        </span>
        <Fld label="Date" value={`${thaiDate(v.date)} , ${v.time} น.`} w={170} />
      </R>
      <Box>
        <R gap={10}>
          <Fld label="HN" value={p.hn} w={80} />
          <Fld label="VN" value={v.vn} w={96} />
          <Fld label="ชื่อ" value={fullName(p)} grow />
          <Fld label="เพศ" value={female ? 'หญิง' : 'ชาย'} w={44} />
          <Fld label="อายุ" value={String(p.age)} w={34} after="ปี" />
        </R>
        <R gap={8} style={SM}>
          <Opt on={!!h.allergy} label="แพ้ยา" />
          <Line value={h.allergy} w={150} />
          <span style={{ flexShrink: 0 }}>ประจำเดือน</span>
          <Opt on={h.menses === 'ปกติ'} label="ปกติ" />
          <Opt on={h.menses === 'ผิดปกติ'} label="ผิดปกติ" />
          <Fld label="LMP" value={h.lmp} w={80} />
          <Opt on={h.menses === 'หมดประจำเดือน'} label="หมดประจำเดือน" />
        </R>
        <R gap={8} style={SM}>
          <Opt on={h.alcohol === null} label="ไม่ดื่มเหล้า" />
          <Opt on={h.alcohol !== null} label="ดื่มเหล้า" />
          <Line value={h.alcohol ?? ''} w={60} />
          <Opt on={h.smoking === null} label="ไม่สูบบุหรี่" />
          <Opt on={h.smoking !== null} label="สูบบุหรี่" />
          <Line value={h.smoking ?? ''} w={60} />
          <Fld label="Social history" value={h.social} grow />
          <Opt on={!h.social} label="N/A" />
        </R>
        <R gap={8} style={SM}>
          <Fld label="โรคประจำตัว" value={h.comorbid} grow />
          <span style={{ flexShrink: 0 }}>วัคซีน</span>
          <Opt on={h.vaccine === 'ครบ'} label="ครบ" />
          <Opt on={h.vaccine === 'ไม่ครบ'} label="ไม่ครบ" />
        </R>
        <R gap={8} style={SM}>
          <span style={{ flexShrink: 0 }}>วัคซีนป้องกันโควิด</span>
          <Opt on={!h.covid.doses} label="ไม่ได้รับ" />
          {[1, 2, 3, 4].map((k) => (
            <Opt key={k} on={h.covid.doses === k} label={String(k)} />
          ))}
          <span style={{ flexShrink: 0 }}>เข็ม สุดท้ายเมื่อ</span>
          <Line value={h.covid.last} w={80} />
          <Fld label="สิทธิการรักษา" value={h.coverage} grow />
        </R>
      </Box>
      <Box style={{ borderTop: 'none', marginTop: -6 }}>
        <R gap={6} style={SM}>
          <span style={{ fontWeight: 700, flexShrink: 0 }}>Nurse note</span>
          <Fld label="CC:" value={v.nurse.cc} grow />
        </R>
        <R gap={6} style={SM}>
          <Fld label="PI:" value={v.nurse.pi} grow />
        </R>
      </Box>
    </>
  );
}

export function OpdCardPaper({ p, v, note }: { p: PersonRef; v: OpdCardVisit; note?: OpdNote | null }) {
  const { kt, vitals: vs, drug: d, meds, summary } = v;
  const get = (r: OpdLabRow[], k: string) => r.find((x) => x[0] === k)?.[1] ?? '';
  const bsa = calc.bsa(vs.ht, vs.bw);
  const u = v.urine24;
  const crcl = calc.crCl(u.totalCr, get(v.renal, 'Cr'));
  const ureacl = calc.ureaCl(u.totalUrea, get(v.renal, 'BUN'));
  const cvs = (['tac', 'csa', 'srl', 'evl'] as const).map((k) => [k, calc.cv(d.history[k])] as const).filter(([, c]) => c);
  const a = note?.appt;
  return (
    <div className="paper-stack">
      {/* ---------- หน้า 1 ---------- */}
      <Page gap={6}>
        <Head p={p} v={v} />
        <Box>
          <R gap={10} style={SM}>
            <span style={{ fontWeight: 700, flexShrink: 0 }}>Status</span>
            <Opt on={kt.deceased} label="Deceased donor KT" />
            <Opt on={!kt.deceased} label="Living donor KT from" />
            <Line value={kt.donorFrom} w={96} />
            <Fld label="KT date" value={thaiDate(kt.ktDate)} w={84} />
            <Opt on={kt.hospital === 'NUH'} label="NUH" />
            <Opt on={kt.hospital !== 'NUH'} label="other" />
            <Line value={kt.hospital === 'NUH' ? '' : kt.hospital} grow />
          </R>
          <R gap={10} style={SM}>
            <Fld label="HLA MM A-B-DR-DQ" value={kt.hlaMm} w={70} />
            <Opt on={!!kt.pra} label="PRA" />
            <Line value={kt.pra} w={90} />
            <Opt on={!!kt.preDsa} label="pre KT DSA" />
            <Line value={kt.preDsa} grow />
          </R>
          <R gap={10} style={SM}>
            <Fld label="CDC crossmatch" value={kt.xm} w={80} />
            <Opt on={!!kt.abo} label="ABOi" />
            <Line value={kt.abo} w={70} />
            <Opt on={kt.prevKt} label="Previous KT" />
            <Opt on={!!kt.cmv} label="CMV IgG D/R" />
            <Line value={kt.cmv} w={50} />
          </R>
        </Box>
        <Grid widths={[1, 1, 1.45, 1.1, 1.05]}>
          {[
            <>
              <ColTitle>Vital sign</ColTitle>
              {(
                [
                  ['BT', vs.bt, '°C'],
                  ['PR', vs.pr, 'bpm'],
                  ['BP', vs.bp, 'mmHg'],
                  ['RR', vs.rr, '/min'],
                  ['HT', vs.ht, 'cm'],
                  ['BW', vs.bw, 'kg'],
                  ['BMI', calc.fx(calc.bmi(vs.ht, vs.bw)), 'kg/m²'],
                  ['BSA', calc.fx(bsa, 2), 'm²'],
                ] as const
              ).map(([l, val, un]) => (
                <M key={l} label={l} value={val} unit={un} lw={24} />
              ))}
            </>,
            <>
              <ColTitle>Lab Cr, eGFR</ColTitle>
              {v.crHistory.slice(0, 6).map((h) => (
                <div key={h.date} style={{ ...XS, borderBottom: '1px dotted #9ca3af', padding: '1px 0' }}>
                  <span style={{ color: MUTE }}>{thaiDate(h.date)}</span>
                  <br />
                  <span style={{ color: VALUE, fontWeight: 500 }}>
                    Cr {h.cr} · eGFR {h.egfr}
                  </span>
                </div>
              ))}
            </>,
            <>
              <ColTitle>Clinical note</ColTitle>
              <Lines text={note?.clinical} min={7} />
            </>,
            <>
              <ColTitle>Physical examination</ColTitle>
              <M label="Edema" value={v.pe.edema} lw={34} />
              <div style={{ display: 'flex', gap: 8, ...SM, marginTop: 2 }}>
                <Opt on={v.pe.tremor} label="Tremor" />
                <Opt on={v.pe.oralUlcer} label="Oral ulcer" />
              </div>
              <Lines text={v.pe.text} min={5} />
            </>,
            <>
              <ColTitle>Pharmacist/Dietician note</ColTitle>
              <Lines text={v.pharm} min={7} />
            </>,
          ]}
        </Grid>
        <Grid widths={[1, 0.9, 1.05, 1.2, 1]}>
          {[
            <>
              <ColTitle>ระดับยากดภูมิ</ColTitle>
              <M xs chk={!!d.tac} label="TAC C0" value={d.tac} unit="ng/mL" lw={52} />
              <M xs chk={!!(d.csa || d.csaC2)} label="CSA C0/C2" value={d.csa || d.csaC2 ? `${d.csa}/${d.csaC2}` : ''} unit="ng/mL" lw={52} />
              <M xs chk={!!d.srl} label="SRL C0" value={d.srl} unit="ng/mL" lw={52} />
              <M xs chk={!!d.evl} label="EVL C0" value={d.evl} unit="ng/mL" lw={52} />
              <M xs label="Time" value={d.time ? `${d.time} น.` : ''} lw={54} />
              <M xs label="AUC" value={d.auc} lw={54} />
              {cvs.length ? cvs.map(([k, c]) => <M xs key={k} label={`%CV ${k.toUpperCase()}`} value={`${calc.fx(c!.cv)} (n=${c!.n})`} lw={54} />) : <M xs label="%CV" lw={54} />}
            </>,
            <>
              <ColTitle>Hematology</ColTitle>
              {labRows(v.heme, 50)}
            </>,
            <>
              <ColTitle>Renal · Electrolyte</ColTitle>
              {labRows(v.renal.slice(0, 7), 64)}
              <M xs label="GFR CKD-EPI Cr-Cys" value={calc.fx(calc.egfrCrCys(get(v.renal, 'Cr'), get(v.renal, 'Cystatin C'), p.age, p.sex === 'female'), 0)} unit="mL/min" lw={64} />
              {labRows(v.renal.slice(7), 64)}
            </>,
            <>
              <ColTitle>Chemistry · Lipid · LFT</ColTitle>
              {labRows(v.chem, 44)}
            </>,
            <>
              <ColTitle>24 hr urine</ColTitle>
              <M xs label="Volume" value={u.volume} unit="mL" lw={50} />
              <M xs label="Total Cr" value={u.totalCr} unit="g" lw={50} />
              <M xs label="Total urea" value={u.totalUrea} unit="g" lw={50} />
              <M xs label="Total protein" value={u.totalProtein} unit="mg" lw={50} />
              <M xs label="DPI" value={calc.fx(calc.dpi(vs.bw, u.totalUrea), 2)} unit="g/kg/d" lw={50} />
              <M xs label="CrCl" value={calc.fx(crcl)} unit="mL/min" lw={50} />
              <M xs label="UreaCl" value={calc.fx(ureacl)} unit="mL/min" lw={50} />
              <M xs label="mGFR" value={calc.fx(calc.mGfr(crcl, ureacl, bsa))} unit="/1.73m²" lw={50} />
              <M xs label="Urine Na" value={u.urineNa} unit="mmol" lw={50} />
              <div style={{ ...XS, fontWeight: 700, marginTop: 3 }}>Urine</div>
              <M xs label="sp.gr / pH" value={`${v.urine.spgr} / ${v.urine.ph}`} lw={50} />
              <M xs label="prot / sugar" value={`${v.urine.protein} / ${v.urine.sugar}`} lw={50} />
              <M xs label="WBC/Leu" value={v.urine.wbc} lw={50} />
              <M xs label="RBC/Blood" value={v.urine.rbc} lw={50} />
              <M xs chk={!!v.urine.uProt} label="UPCI" value={calc.fx(calc.ratio(v.urine.uProt, v.urine.uCr), 2)} unit="g/g" lw={36} />
              <M xs chk={!!v.urine.uMalb} label="MAU/Cr" value={calc.fx(calc.ratio(v.urine.uMalb, v.urine.uCr) === null ? null : (calc.ratio(v.urine.uMalb, v.urine.uCr) as number) * 100)} unit="mg/g" lw={36} />
              <div style={{ ...XS, fontWeight: 700, marginTop: 3 }}>Other Lab</div>
              <Lines text={v.otherLab.join('\n')} min={1} />
            </>,
          ]}
        </Grid>
      </Page>

      {/* ---------- หน้า 2 ---------- */}
      <Page gap={6}>
        <R style={{ justifyContent: 'space-between' }}>
          <span style={{ fontWeight: 700 }}>OPD card KT (ต่อ)</span>
          <span style={{ color: MUTE }}>
            HN {p.hn} · {fullName(p)} · {thaiDate(v.date)}
          </span>
        </R>
        <Grid widths={[1.35, 1.35, 0.65, 0.95]}>
          {[
            <>
              <ColTitle>ยากดภูมิ · ยาป้องกันการติดเชื้อ</ColTitle>
              {meds.immuno.map(([l, val]) => (
                <M key={l} label={l} value={val} lw={92} />
              ))}
            </>,
            <>
              <ColTitle>ยาอื่น</ColTitle>
              {meds.support.map(([l, val]) => (
                <M key={l} label={l} value={val} lw={92} />
              ))}
            </>,
            <>
              <ColTitle>Other Med</ColTitle>
              <Lines text={meds.other.join('\n')} min={8} />
            </>,
            <>
              <ColTitle>Review medications</ColTitle>
              <div style={{ ...XS, color: MUTE }}>ยาของแพทย์ท่านอื่น 3 เดือนก่อนหน้า</div>
              <Lines text={meds.review.map((r) => `${r.drug} (${r.by})`).join('\n')} min={7} />
            </>,
          ]}
        </Grid>
        <Box style={{ borderTop: 'none', marginTop: -6 }}>
          <div style={{ ...SM, fontWeight: 700 }}>การรักษาเพิ่มเติม (ไม่เกี่ยวกับการสั่งยา)</div>
          <Lines text={note?.extraTx} min={1} />
        </Box>
        <Grid widths={[1.55, 1]}>
          {[
            <>
              <R gap={12} style={{ ...SM, alignItems: 'center' }}>
                <span style={{ fontWeight: 700 }}>Summary:</span>
                {(['Stable', 'Deteriorated', 'Improved graft function'] as const).map((g) => (
                  <Opt key={g} on={summary.graft === g} label={g} />
                ))}
                <span style={{ ...XS, color: MUTE }}>N185</span>
              </R>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 1, marginTop: 3 }}>
                {summary.items.map((x) => (
                  <M key={x.name} label={<span>{x.name}{x.icd ? <span style={{ ...XS, color: MUTE }}> {x.icd}</span> : null}</span>} value={x.detail} lw={200} />
                ))}
              </div>
            </>,
            <>
              <ColTitle>Last investigations</ColTitle>
              <M label="Kidney Biopsy" value={[v.last.biopsy.date && thaiDate(v.last.biopsy.date), v.last.biopsy.result].filter(Boolean).join(' · ')} lw={78} />
              <div style={{ ...XS, color: MUTE }}>USG abdomen / upper abdomen / whole abdomen / KUB / doppler renal a.</div>
              <NoteLine>{[v.last.usg.type, v.last.usg.date && thaiDate(v.last.usg.date), v.last.usg.result].filter(Boolean).join(' · ') || undefined}</NoteLine>
              <div style={{ ...XS, color: MUTE }}>CT abdomen / whole abdomen / upper abdomen / KUB / MRA renal a.</div>
              <NoteLine>{[v.last.ct.type, v.last.ct.date && thaiDate(v.last.ct.date), v.last.ct.result].filter(Boolean).join(' · ') || undefined}</NoteLine>
              <M label="DSA/PRA" value={v.last.dsa} lw={44} />
            </>,
          ]}
        </Grid>
        <Box>
          <div style={{ ...SM, fontWeight: 700 }}>นัดติดตามอาการ</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: 12, rowGap: 2, ...SM }}>
            {APPT_LABS.map((l) => (
              <Opt key={l} on={!!a?.labs.includes(l)} label={a?.yearly[l] && a.labs.includes(l) ? `${l} (ปีละ ${a.yearly[l]} ครั้ง)` : l} />
            ))}
          </div>
          <R gap={10} style={SM}>
            <span style={{ flexShrink: 0 }}>*Drug level at</span>
            <Opt on={a?.drugTime === '07:00'} label="7.00 am" />
            <Opt on={a?.drugTime === '08:00'} label="8.00 am" />
            <Line value={a && a.drugTime !== '07:00' && a.drugTime !== '08:00' ? `${a.drugTime} น.` : ''} w={70} />
            {APPT_DRUGS.map((x) => (
              <Opt key={x} on={!!a?.drugs.includes(x)} label={x} />
            ))}
          </R>
          <R gap={6} style={SM}>
            <Fld label="Lab อื่นๆ" value={a?.other} grow />
          </R>
        </Box>
        <Box style={{ borderTop: 'none', marginTop: -6 }}>
          <div style={{ ...SM, fontWeight: 700 }}>คำแนะนำหลังการตรวจรักษา</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: 12, rowGap: 2, ...SM }}>
            {ADVICE.map((x) => (
              <Opt key={x} on={!!note?.advice.items.includes(x)} label={x} />
            ))}
          </div>
          <Lines text={note?.advice.text} min={1} />
          <R style={{ justifyContent: 'flex-end', ...SM }} gap={4}>
            <Fld label="ลงชื่อ" value={note?.advice.nurse} w={170} after="พยาบาล/เจ้าหน้าที่" />
          </R>
        </Box>
        <Box style={{ borderTop: 'none', marginTop: -6 }}>
          <div style={{ ...SM, fontWeight: 700 }}>Additional treatment</div>
          <Lines text={note?.additional} min={2} />
          <R gap={14} style={SM}>
            <Fld label="Follow up" value={v.followUp} w={140} />
            <span style={{ flex: 1 }} />
            <Fld label="Physician" value={v.physician} w={180} after="M.D." />
            <Fld label="ว." value={v.license} w={56} />
          </R>
        </Box>
      </Page>
    </div>
  );
}
