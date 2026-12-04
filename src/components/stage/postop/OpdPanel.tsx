import { useState } from 'react';
import { Activity } from 'lucide-react';
import type { PersonKind, PersonRef } from '@/types';
import { SubNav } from './common';
import { OpdCard } from './OpdCard';
import { FollowupRounds } from './FollowupRounds';

/**
 * ติดตาม OPD — ข้อมูลดึงจาก iMed (แพทย์/พยาบาลบันทึกใน iMed ตามปกติ) · OPD card KT มีบางส่วนกรอกในระบบ KT (ดู OpdCard.tsx)
 * ขั้นตอนย่อยมีแค่ OPD card KT (ผู้รับและผู้บริจาค ฟอร์มเดียวกัน)
 */
interface P {
  person: PersonRef;
  kind: PersonKind;
  filled: boolean;
}

export function OpdPanel({ person, kind, filled }: P) {
  const [sel, setSel] = useState('visits');
  const items = [
    { key: 'visits', num: '1', title: 'OPD card KT', sub: 'ข้อมูลจาก iMed + แพทย์/พยาบาลกรอก', icon: Activity, tint: '#dbeafe', fg: '#2563eb', done: filled },
  ];
  return (
    <>
      <FollowupRounds person={person} kind={kind} />
      <SubNav items={items} sel={sel} onSel={setSel}>
        {sel === 'visits' && <OpdCard person={person} kind={kind} />}
      </SubNav>
    </>
  );
}
