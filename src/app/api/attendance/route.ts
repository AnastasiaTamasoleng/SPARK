import { NextResponse, NextRequest } from 'next/server';
import { supabase } from '@/lib/supabase';
import { getSession } from '@/lib/auth';
import { ROLES } from '@/lib/constants';

const ATTENDANCE_STATUSES = ['hadir', 'terlambat', 'izin', 'sakit', 'alpha'] as const;
type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

async function getWaliKelas(userId: number): Promise<string | null> {
  const { data } = await supabase
    .from('users')
    .select('wali_kelas')
    .eq('id', userId)
    .single();
  return data?.wali_kelas || null;
}

// GET /api/attendance?date=YYYY-MM-DD&class_name=X&student_id=N
export async function GET(request: NextRequest) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    if (session.role === ROLES.ADMIN_PEMBINA_ASRAMA) {
      return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const date = searchParams.get('date');
    const startDate = searchParams.get('start_date');
    const endDate = searchParams.get('end_date');
    const className = searchParams.get('class_name');
    const studentId = searchParams.get('student_id');

    let query = supabase
      .from('attendances')
      .select(`
        id, class_name, attendance_date, status, notes, created_at,
        student:users!attendances_student_id_fkey(id, name, nomor_induk, kelas),
        recorder:users!attendances_recorded_by_fkey(id, name)
      `)
      .order('attendance_date', { ascending: false })
      .order('id', { ascending: true });

    if (session.role === ROLES.SISWA) {
      // Students can only ever see their own records
      query = query.eq('student_id', session.id);
    } else if (session.role === ROLES.GURU) {
      // Teachers can only see their own homeroom class
      const waliKelas = await getWaliKelas(session.id);
      if (!waliKelas) {
        return NextResponse.json({ message: 'Anda belum ditugaskan sebagai wali kelas' }, { status: 403 });
      }
      if (className && className !== waliKelas) {
        return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
      }
      query = query.eq('class_name', waliKelas);
      if (studentId) query = query.eq('student_id', studentId);
    } else {
      // Kesiswaan can see everything, with optional filters
      if (className) query = query.eq('class_name', className);
      if (studentId) query = query.eq('student_id', studentId);
    }

    if (date) query = query.eq('attendance_date', date);
    if (startDate) query = query.gte('attendance_date', startDate);
    if (endDate) query = query.lte('attendance_date', endDate);

    const { data, error } = await query;
    if (error) throw error;

    return NextResponse.json(data);
  } catch (error) {
    console.error('Fetch attendance error:', error);
    return NextResponse.json({ message: 'Gagal mengambil data absensi' }, { status: 500 });
  }
}

// POST /api/attendance
// Body: { class_name, date, records: [{ student_id, status, notes? }] }
export async function POST(request: NextRequest) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    if (session.role !== ROLES.GURU && session.role !== ROLES.KESISWAAN) {
      return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json();
    const { class_name, date, records } = body as {
      class_name?: string;
      date?: string;
      records?: { student_id?: number; status?: string; notes?: string }[];
    };

    if (!class_name || !date || !Array.isArray(records) || records.length === 0) {
      return NextResponse.json({ message: 'Data absensi tidak lengkap' }, { status: 400 });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json({ message: 'Format tanggal tidak valid' }, { status: 400 });
    }

    // Teachers may only mark attendance for their own homeroom class
    if (session.role === ROLES.GURU) {
      const waliKelas = await getWaliKelas(session.id);
      if (!waliKelas || waliKelas !== class_name) {
        return NextResponse.json({ message: 'Anda hanya dapat mengisi absensi kelas binaan Anda' }, { status: 403 });
      }
    }

    // Every submitted student must actually belong to the class
    const studentIds = records.map((r) => r.student_id).filter((id): id is number => typeof id === 'number');
    if (studentIds.length !== records.length) {
      return NextResponse.json({ message: 'student_id tidak valid' }, { status: 400 });
    }

    const { data: validStudents, error: studentsError } = await supabase
      .from('users')
      .select('id')
      .in('id', studentIds)
      .eq('role', ROLES.SISWA)
      .eq('kelas', class_name);

    if (studentsError) throw studentsError;
    const validIds = new Set((validStudents || []).map((s: { id: number }) => s.id));
    if (validIds.size !== studentIds.length) {
      return NextResponse.json({ message: 'Terdapat siswa yang bukan anggota kelas ini' }, { status: 400 });
    }

    const rows = records.map((r) => ({
      student_id: r.student_id!,
      class_name,
      attendance_date: date,
      status: r.status as AttendanceStatus,
      notes: r.notes || null,
      recorded_by: session.id,
    }));

    const invalidStatus = rows.find((r) => !ATTENDANCE_STATUSES.includes(r.status));
    if (invalidStatus) {
      return NextResponse.json({ message: `Status tidak valid: ${invalidStatus.status}` }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('attendances')
      .upsert(rows, { onConflict: 'student_id,attendance_date' })
      .select('id, student_id, class_name, attendance_date, status');

    if (error) throw error;

    // Auto-generate pending point requests (-2) for students marked Alpha.
    // They appear in the Kesiswaan "Validasi" page for approve/reject.
    const alphaIds = records.filter((r) => r.status === 'alpha').map((r) => r.student_id!);
    const nonAlphaIds = records.filter((r) => r.status !== 'alpha').map((r) => r.student_id!);
    const autoNote = `Alpha otomatis - absensi ${date}`;
    let autoRequestsCreated = 0;

    // Remove stale pending auto-requests for students no longer marked Alpha
    if (nonAlphaIds.length > 0) {
      await supabase
        .from('point_requests')
        .delete()
        .eq('notes', autoNote)
        .eq('status', 'pending')
        .in('student_id', nonAlphaIds);
    }

    if (alphaIds.length > 0) {
      // Find (or provision) the Alpha violation category
      let { data: category } = await supabase
        .from('point_categories')
        .select('id, points_value')
        .ilike('name', '%alpha%')
        .eq('type', 'pelanggaran')
        .limit(1)
        .maybeSingle();

      if (!category) {
        const { data: created, error: catError } = await supabase
          .from('point_categories')
          .insert({ name: 'Alpha / Tidak Hadir', type: 'pelanggaran', severity: 'ringan', points_value: -2 })
          .select('id, points_value')
          .single();
        if (catError) throw catError;
        category = created;
      }

      const { data: activeSemester } = await supabase
        .from('semesters')
        .select('id')
        .eq('is_active', true)
        .maybeSingle();

      for (const studentId of alphaIds) {
        // Skip if a request for this student+date already exists (any status)
        const { data: existing } = await supabase
          .from('point_requests')
          .select('id')
          .eq('student_id', studentId)
          .eq('notes', autoNote)
          .limit(1);
        if (existing && existing.length > 0) continue;

        const { error: reqError } = await supabase.from('point_requests').insert({
          student_id: studentId,
          category_id: category.id,
          semester_id: activeSemester?.id ?? null,
          recorder_id: session.id,
          points_value: category.points_value,
          notes: autoNote,
          status: 'pending',
        });
        if (reqError) throw reqError;
        autoRequestsCreated++;
      }
    }

    return NextResponse.json({
      message: 'Absensi berhasil disimpan',
      data,
      auto_requests_created: autoRequestsCreated,
    });
  } catch (error) {
    console.error('Save attendance error:', error);
    return NextResponse.json({ message: 'Gagal menyimpan absensi' }, { status: 500 });
  }
}
