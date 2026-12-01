'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Info, Save, Users } from 'lucide-react';
import { toast } from 'sonner';

const STATUS_OPTIONS = [
  { value: 'hadir', label: 'Hadir', color: 'text-green-600' },
  { value: 'terlambat', label: 'Terlambat', color: 'text-yellow-600' },
  { value: 'izin', label: 'Izin', color: 'text-blue-600' },
  { value: 'sakit', label: 'Sakit', color: 'text-orange-600' },
  { value: 'alpha', label: 'Alpha', color: 'text-red-600' },
] as const;

type AttendanceStatus = (typeof STATUS_OPTIONS)[number]['value'];

type TeacherInfo = {
  id: number;
  name: string;
  wali_kelas?: string | null;
};

type Student = {
  id: number;
  nomor_induk: string;
  name: string;
  kelas?: string | null;
};

type AttendanceRecord = {
  student_id: number;
  status: AttendanceStatus;
};

function todayString() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export default function AbsensiPage() {
  const [teacherInfo, setTeacherInfo] = useState<TeacherInfo | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [date, setDate] = useState(todayString());
  const [statuses, setStatuses] = useState<Record<number, AttendanceStatus>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const resMe = await fetch(`/api/auth/me?t=${Date.now()}`, { cache: 'no-store' });
        if (resMe.ok && !cancelled) setTeacherInfo(await resMe.json());
      } catch (error) {
        console.error(error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const waliKelas = teacherInfo?.wali_kelas;
    if (!waliKelas) return;
    let cancelled = false;

    (async () => {
      try {
        const [resStudents, resAttendance] = await Promise.all([
          fetch(`/api/users?role=siswa&kelas=${encodeURIComponent(waliKelas)}`),
          fetch(`/api/attendance?class_name=${encodeURIComponent(waliKelas)}&date=${date}`),
        ]);

        let studentsData: Student[] = [];
        if (resStudents.ok) {
          studentsData = await resStudents.json();
          if (!cancelled) setStudents(studentsData);
        }

        const next: Record<number, AttendanceStatus> = {};
        if (resAttendance.ok) {
          const attendanceData: AttendanceRecord[] = await resAttendance.json();
          for (const record of attendanceData) {
            next[record.student_id] = record.status;
          }
        }
        if (!cancelled) {
          const merged: Record<number, AttendanceStatus> = {};
          for (const s of studentsData) {
            merged[s.id] = next[s.id] || 'hadir';
          }
          setStatuses(merged);
        }
      } catch (error) {
        console.error(error);
        if (!cancelled) toast.error('Gagal memuat data absensi');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [teacherInfo?.wali_kelas, date, refreshKey]);

  const handleSave = async () => {
    if (!teacherInfo?.wali_kelas || students.length === 0) return;
    setSaving(true);
    try {
      const records = students.map((s) => ({
        student_id: s.id,
        status: statuses[s.id] || 'hadir',
      }));
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          class_name: teacherInfo.wali_kelas,
          date,
          records,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Gagal menyimpan absensi');
      const extra =
        data.auto_requests_created > 0
          ? ` — ${data.auto_requests_created} request poin Alpha dibuat untuk validasi`
          : '';
      toast.success(`Absensi ${students.length} siswa berhasil disimpan${extra}`);
      setRefreshKey((k) => k + 1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Gagal menyimpan absensi');
    } finally {
      setSaving(false);
    }
  };

  const summary = students.reduce(
    (acc, s) => {
      const st = statuses[s.id] || 'hadir';
      acc[st] = (acc[st] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

  if (loading && !teacherInfo) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-slate-500">Memuat data...</div>
      </div>
    );
  }

  if (teacherInfo && !teacherInfo.wali_kelas) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#1B2A4A] tracking-tight">Input Absensi</h1>
          <p className="text-slate-500">Catat kehadiran siswa di kelas binaan Anda</p>
        </div>
        <Card className="shadow-sm">
          <CardContent className="py-16">
            <div className="flex flex-col items-center justify-center text-center space-y-4">
              <div className="h-16 w-16 bg-slate-100 rounded-full flex items-center justify-center">
                <Users className="h-8 w-8 text-slate-400" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-slate-800">Bukan Wali Kelas</h3>
                <p className="text-slate-500 mt-2 max-w-md">
                  Anda saat ini tidak ditugaskan sebagai wali kelas. Hubungi Admin Kesiswaan untuk penugasan wali kelas.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1B2A4A] tracking-tight">Input Absensi</h1>
        <p className="text-slate-500">Kelas {teacherInfo?.wali_kelas} — catat kehadiran harian siswa</p>
      </div>

      <Card className="shadow-sm">
        <CardHeader className="pb-4 border-b bg-slate-50/50">
          <div className="flex flex-col sm:flex-row sm:items-end gap-4 justify-between">
            <div className="space-y-1.5">
              <Label htmlFor="attendance-date">Tanggal</Label>
              <Input
                id="attendance-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full sm:w-48 bg-white"
              />
            </div>
            <div className="flex flex-wrap gap-3 text-sm">
              {STATUS_OPTIONS.map((opt) => (
                <span key={opt.value} className={opt.color}>
                  {opt.label}: {summary[opt.value] || 0}
                </span>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          {students.length === 0 ? (
            <div className="text-center py-8 text-slate-500 flex flex-col items-center">
              <Info className="h-8 w-8 text-slate-300 mb-2" />
              <p>Tidak ada siswa di kelas ini.</p>
            </div>
          ) : (
            <>
              <div className="rounded-md border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">No</TableHead>
                      <TableHead>Nomor Induk</TableHead>
                      <TableHead>Nama Siswa</TableHead>
                      <TableHead className="w-48">Status Kehadiran</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {students.map((student, index) => (
                      <TableRow key={student.id}>
                        <TableCell className="text-slate-500">{index + 1}</TableCell>
                        <TableCell>{student.nomor_induk}</TableCell>
                        <TableCell className="font-medium">{student.name}</TableCell>
                        <TableCell>
                          <Select
                            value={statuses[student.id] || 'hadir'}
                            onValueChange={(value) =>
                              setStatuses((prev) => ({
                                ...prev,
                                [student.id]: value as AttendanceStatus,
                              }))
                            }
                          >
                            <SelectTrigger className="w-full sm:w-44">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {STATUS_OPTIONS.map((opt) => (
                                <SelectItem key={opt.value} value={opt.value}>
                                  <span className={opt.color}>{opt.label}</span>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="mt-4 flex items-center justify-between">
                <p className="text-sm text-slate-500">
                  Pilih status kehadiran tiap siswa, lalu simpan. Data dapat diubah ulang untuk tanggal yang sama.
                </p>
                <Button
                  onClick={handleSave}
                  disabled={saving}
                  className="bg-[#1B2A4A] hover:bg-[#2A3F6E] text-white"
                >
                  <Save className="mr-2 h-4 w-4" />
                  {saving ? 'Menyimpan...' : 'Simpan Absensi'}
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
