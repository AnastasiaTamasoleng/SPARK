// Seed DUMMY attendance data for SPARK (requires migrations/20261201_attendance.sql to be applied first).
// Usage: node scripts/seed-attendance.mjs [days]
//   days = number of past school days to generate (default 15)
import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!supabaseUrl || !supabaseKey) {
  console.error('Missing Supabase env vars (.env)');
  process.exit(1);
}
const supabase = createClient(supabaseUrl, supabaseKey);

const DAYS = parseInt(process.argv[2] || '15', 10);

// Deterministic PRNG so re-runs produce the same data
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261201);

// Weighted status distribution
const STATUSES = [
  ['hadir', 0.88],
  ['terlambat', 0.05],
  ['izin', 0.03],
  ['sakit', 0.02],
  ['alpha', 0.02],
];
function pickStatus() {
  const r = rand();
  let acc = 0;
  for (const [status, weight] of STATUSES) {
    acc += weight;
    if (r <= acc) return status;
  }
  return 'hadir';
}

function toDateString(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Last N weekdays ending today
function schoolDays(count) {
  const days = [];
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  while (days.length < count) {
    const day = d.getDay();
    if (day !== 0 && day !== 6) days.push(new Date(d));
    d.setDate(d.getDate() - 1);
  }
  return days.reverse();
}

async function main() {
  console.log(`Fetching users...`);
  const { data: students, error: sErr } = await supabase
    .from('users')
    .select('id, name, kelas')
    .eq('role', 'siswa')
    .not('kelas', 'is', null);
  if (sErr) throw sErr;
  if (!students?.length) {
    console.error('No siswa users with kelas found.');
    process.exit(1);
  }

  const { data: staff, error: stErr } = await supabase
    .from('users')
    .select('id, role, wali_kelas')
    .in('role', ['guru', 'kesiswaan']);
  if (stErr) throw stErr;

  // recorded_by: prefer the guru who is wali of that class, else first kesiswaan, else null
  const waliByClass = {};
  let fallbackRecorder = null;
  for (const u of staff || []) {
    if (u.role === 'guru' && u.wali_kelas && !waliByClass[u.wali_kelas]) {
      waliByClass[u.wali_kelas] = u.id;
    }
    if (u.role === 'kesiswaan' && !fallbackRecorder) fallbackRecorder = u.id;
  }

  const dates = schoolDays(DAYS);
  const rows = [];
  for (const student of students) {
    const recorder = waliByClass[student.kelas] || fallbackRecorder || null;
    for (const date of dates) {
      rows.push({
        student_id: student.id,
        class_name: student.kelas,
        attendance_date: toDateString(date),
        status: pickStatus(),
        recorded_by: recorder,
        notes: null,
      });
    }
  }

  console.log(`Upserting ${rows.length} dummy attendance records (${students.length} students x ${dates.length} days)...`);
  const CHUNK = 500;
  let done = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK);
    const { error } = await supabase
      .from('attendances')
      .upsert(chunk, { onConflict: 'student_id,attendance_date' });
    if (error) {
      console.error('Upsert failed at chunk', i, error.message);
      process.exit(1);
    }
    done += chunk.length;
    process.stdout.write(`\r  ${done}/${rows.length}`);
  }
  console.log('\nDone. Dummy attendance seeded.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
