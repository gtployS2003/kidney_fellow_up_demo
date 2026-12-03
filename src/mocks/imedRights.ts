/** ตัวอย่างค่า rights จาก GetPatientInfoHD (เดโม) — ระบบจริงเรียก iMed API ด้วย HN / pid */
const SAMPLES = [
  'UC สิทธิหลักประกันสุขภาพแห่งชาติ (บัตรทอง) · รพ.มหาวิทยาลัยนเรศวร',
  'SSS ประกันสังคม · รพ.มหาวิทยาลัยนเรศวร',
  'CSMBS ข้าราชการ (เบิกจ่ายตรง กรมบัญชีกลาง)',
  'LGO ข้าราชการส่วนท้องถิ่น',
  'ชำระเงินเอง',
];

export function imedRightsOf(hn: string): string {
  const n = [...hn].reduce((a, c) => a + c.charCodeAt(0), 0);
  return SAMPLES[n % SAMPLES.length];
}
