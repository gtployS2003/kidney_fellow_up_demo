import { Database, Info } from 'lucide-react';
import { ChoiceChips, Select, TextInput } from '@/components/ui/Form';
import { COVERAGE, RELATION, RELATION_OTHER } from '@/lib/lookups';
import { imedRightsOf } from '@/mocks/imedRights';
import { cn } from '@/lib/format';

/**
 * ความสัมพันธ์ — dropdown ตาม Lookup relation · เลือก “อื่นๆ” แล้วพิมพ์เอง
 * ค่า value = ชื่อในรายการ หรือข้อความที่พิมพ์ (API แปลงเป็น Relation = other + RelationOther)
 */
export function RelationSelect({ value, onChange, compact, className }: { value: string; onChange: (v: string) => void; compact?: boolean; className?: string }) {
  // ไม่เก็บ state ภายใน: เลือก “อื่นๆ” → value = 'อื่นๆ' จนกว่าจะพิมพ์ระบุ
  const isOther = value === RELATION_OTHER || (value !== '' && !RELATION.includes(value));
  return (
    <div className={cn('flex gap-2', compact ? 'flex-col' : 'flex-wrap items-center', className)}>
      <Select className={compact ? '!h-9 w-full' : '!w-[220px]'} value={isOther ? RELATION_OTHER : value} onChange={(e) => onChange(e.target.value)}>
        <option value="">เลือก…</option>
        {[...RELATION, RELATION_OTHER].map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </Select>
      {isOther && (
        <TextInput
          className={compact ? '!h-9 w-full' : '!h-[42px] !w-[220px]'}
          placeholder="ระบุความสัมพันธ์ เช่น พี่ชาย"
          value={value === RELATION_OTHER ? '' : value}
          onChange={(e) => onChange(e.target.value || RELATION_OTHER)}
        />
      )}
    </div>
  );
}

/**
 * สิทธิการรักษา — แสดงค่า rights จาก iMed (GetPatientInfoHD) ให้เห็น แล้วผู้กรอกเลือกเองจาก 7 ตัวเลือก
 * (ไม่เลือกให้อัตโนมัติ · บันทึกเฉพาะตัวเลือกที่ผู้กรอกเลือก → Person.Coverage)
 */
export function CoverageField({ hn, value, onChange }: { hn: string; value: string; onChange: (v: string) => void }) {
  const rights = hn.trim().length >= 6 ? imedRightsOf(hn.trim()) : null;
  return (
    <div className="flex flex-col gap-2.5">
      <div className={cn('flex flex-wrap items-center gap-2 rounded-[10px] border px-3 py-2 text-[12.5px]', rights ? 'border-teal-200 bg-teal-50 text-teal-900' : 'border-slate-200 bg-slate-50 text-slate-500')}>
        <Database className="h-3.5 w-3.5 shrink-0" />
        {rights ? (
          <>
            <span className="font-semibold">สิทธิจาก iMed (rights):</span>
            <span>{rights}</span>
          </>
        ) : (
          <span>กรอก HN เพื่อดูสิทธิการรักษาจาก iMed</span>
        )}
      </div>
      <ChoiceChips options={COVERAGE} value={value} onChange={onChange} />
      <p className="flex items-center gap-1.5 text-[11.5px] text-slate-500">
        <Info className="h-3.5 w-3.5" /> เลือกสิทธิที่ตรงกับค่าจาก iMed เอง — ระบบไม่เลือกให้อัตโนมัติ
      </p>
    </div>
  );
}
