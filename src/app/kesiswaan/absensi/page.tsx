'use client';

import { Fragment, useState, useEffect, useMemo } from 'react';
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
import { CalendarCheck, ChevronDown, ChevronRight, Download, Info, Search } from 'lucide-react';
import { toast } from 'sonner';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const STATUS_OPTIONS = [
  { value: 'hadir', label: 'Hadir' },
  { value: 'terlambat', label: 'Terlambat' },
  { value: 'izin', label: 'Izin' },
  { value: 'sakit', label: 'Sakit' },
  { value: 'alpha', label: 'Alpha' },
] as const;

const STATUS_LABEL: Record<string, string> = Object.fromEntries(
  STATUS_OPTIONS.map((o) => [o.value, o.label])
);

type AttendanceRecord = {
  id: number;
  class_name: string;
  attendance_date: string;
  status: string;
  notes?: string | null;
  student?: { id: number; name: string; nomor_induk: string; kelas?: string | null };
};

type Student = {
  id: number;
  nomor_induk: string;
  name: string;
  kelas?: string | null;
};

type StatusCounts = Record<string, number>;

type ClassStat = {
  className: string;
  waliKelas: string;
  totalStudents: number;
  counts: StatusCounts;
  totalRecords: number;
  rate: number;
};

type StudentStat = {
  studentId: number;
  name: string;
  nomorInduk: string;
  counts: StatusCounts;
  totalRecords: number;
  rate: number;
};

function rateOf(counts: StatusCounts, total: number) {
  if (total === 0) return 0;
  return Math.round((((counts.hadir || 0) + (counts.terlambat || 0)) / total) * 100);
}

function emptyCounts(): StatusCounts {
  return { hadir: 0, terlambat: 0, izin: 0, sakit: 0, alpha: 0 };
}

function formatDateID(dateString: string) {
  return new Date(`${dateString}T00:00:00`).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function sanitizeFileName(name: string) {
  return name.replace(/[^a-zA-Z0-9-_ ]/g, '').replace(/\s+/g, '_').slice(0, 80);
}

export default function AbsensiReportPage() {
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [waliMap, setWaliMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<'pdf' | 'excel' | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const params = new URLSearchParams();
        if (startDate) params.set('start_date', startDate);
        if (endDate) params.set('end_date', endDate);
        if (classFilter !== 'all') params.set('class_name', classFilter);

        const [resAttendance, resStudents, resGuru] = await Promise.all([
          fetch(`/api/attendance?${params.toString()}&t=${Date.now()}`, { cache: 'no-store' }),
          fetch('/api/users?role=siswa'),
          fetch('/api/users?role=guru'),
        ]);

        if (resAttendance.ok && !cancelled) setRecords(await resAttendance.json());
        if (resStudents.ok && !cancelled) setStudents(await resStudents.json());
        if (resGuru.ok && !cancelled) {
          const gurus: { name: string; wali_kelas?: string | null }[] = await resGuru.json();
          const map: Record<string, string> = {};
          for (const g of gurus) {
            if (g.wali_kelas && !map[g.wali_kelas]) map[g.wali_kelas] = g.name;
          }
          if (!cancelled) setWaliMap(map);
        }
      } catch (error) {
        console.error(error);
        if (!cancelled) toast.error('Gagal memuat data absensi');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [startDate, endDate, classFilter]);

  const classNames = useMemo(() => {
    const set = new Set<string>();
    students.forEach((s) => s.kelas && set.add(s.kelas));
    records.forEach((r) => r.class_name && set.add(r.class_name));
    return Array.from(set).sort();
  }, [students, records]);

  // Apply status + search filters client-side
  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (q) {
        const name = r.student?.name?.toLowerCase() || '';
        const nis = r.student?.nomor_induk?.toLowerCase() || '';
        if (!name.includes(q) && !nis.includes(q)) return false;
      }
      return true;
    });
  }, [records, statusFilter, search]);

  const { classStats, studentStatsByClass } = useMemo(() => {
    const classMap = new Map<string, ClassStat>();
    const studentMap = new Map<string, Map<number, StudentStat>>();

    // Seed classes from enrolled students so empty classes still appear
    for (const s of students) {
      if (!s.kelas) continue;
      if (!classMap.has(s.kelas)) {
        classMap.set(s.kelas, {
          className: s.kelas,
          waliKelas: waliMap[s.kelas] || '-',
          totalStudents: 0,
          counts: emptyCounts(),
          totalRecords: 0,
          rate: 0,
        });
      }
      classMap.get(s.kelas)!.totalStudents += 1;
      if (!studentMap.has(s.kelas)) studentMap.set(s.kelas, new Map());
      studentMap.get(s.kelas)!.set(s.id, {
        studentId: s.id,
        name: s.name,
        nomorInduk: s.nomor_induk,
        counts: emptyCounts(),
        totalRecords: 0,
        rate: 0,
      });
    }

    for (const r of filteredRecords) {
      if (!classMap.has(r.class_name)) {
        classMap.set(r.class_name, {
          className: r.class_name,
          waliKelas: waliMap[r.class_name] || '-',
          totalStudents: 0,
          counts: emptyCounts(),
          totalRecords: 0,
          rate: 0,
        });
        studentMap.set(r.class_name, new Map());
      }
      const cs = classMap.get(r.class_name)!;
      cs.counts[r.status] = (cs.counts[r.status] || 0) + 1;
      cs.totalRecords += 1;

      const sm = studentMap.get(r.class_name)!;
      const sid = r.student?.id;
      if (sid != null) {
        let st = sm.get(sid);
        if (!st) {
          st = {
            studentId: sid,
            name: r.student?.name || `Siswa #${sid}`,
            nomorInduk: r.student?.nomor_induk || '-',
            counts: emptyCounts(),
            totalRecords: 0,
            rate: 0,
          };
          sm.set(sid, st);
        }
        st.counts[r.status] = (st.counts[r.status] || 0) + 1;
        st.totalRecords += 1;
      }
    }

    const classStats: ClassStat[] = [];
    const studentStatsByClass: Record<string, StudentStat[]> = {};
    for (const [name, cs] of classMap) {
      cs.rate = rateOf(cs.counts, cs.totalRecords);
      classStats.push(cs);
      const list = Array.from(studentMap.get(name)?.values() || []).sort((a, b) =>
        a.name.localeCompare(b.name)
      );
      for (const st of list) st.rate = rateOf(st.counts, st.totalRecords);
      studentStatsByClass[name] = list;
    }
    classStats.sort((a, b) => a.className.localeCompare(b.className));
    return { classStats, studentStatsByClass };
  }, [filteredRecords, students, waliMap]);

  const toggleClass = (name: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const dateRangeLabel = () => {
    if (startDate && endDate) return `${formatDateID(startDate)} s/d ${formatDateID(endDate)}`;
    if (startDate) return `mulai ${formatDateID(startDate)}`;
    if (endDate) return `s/d ${formatDateID(endDate)}`;
    return 'Semua Tanggal';
  };

  const buildExportRows = () => {
    const summaryRows = classStats.map((c) => ({
      Kelas: c.className,
      'Wali Kelas': c.waliKelas,
      'Total Siswa': c.totalStudents,
      Hadir: c.counts.hadir || 0,
      Terlambat: c.counts.terlambat || 0,
      Izin: c.counts.izin || 0,
      Sakit: c.counts.sakit || 0,
      Alpha: c.counts.alpha || 0,
      'Total Catatan': c.totalRecords,
      'Tingkat Kehadiran (%)': c.rate,
    }));

    const studentRows: Record<string, string | number>[] = [];
    for (const cs of classStats) {
      for (const st of studentStatsByClass[cs.className] || []) {
        if (st.totalRecords === 0 && search) continue;
        studentRows.push({
          Kelas: cs.className,
          'Wali Kelas': cs.waliKelas,
          'Nomor Induk': st.nomorInduk,
          'Nama Siswa': st.name,
          Hadir: st.counts.hadir || 0,
          Terlambat: st.counts.terlambat || 0,
          Izin: st.counts.izin || 0,
          Sakit: st.counts.sakit || 0,
          Alpha: st.counts.alpha || 0,
          'Total Catatan': st.totalRecords,
          'Tingkat Kehadiran (%)': st.rate,
        });
      }
    }

    const detailRows = filteredRecords.map((r) => ({
      Tanggal: formatDateID(r.attendance_date),
      Kelas: r.class_name,
      'Nomor Induk': r.student?.nomor_induk || '-',
      'Nama Siswa': r.student?.name || '-',
      Status: STATUS_LABEL[r.status] || r.status,
      Catatan: r.notes || '-',
    }));

    return { summaryRows, studentRows, detailRows };
  };

  const handleExportExcel = () => {
    setExporting('excel');
    try {
      const { summaryRows, studentRows, detailRows } = buildExportRows();
      if (summaryRows.length === 0) {
        toast.error('Tidak ada data untuk diekspor');
        return;
      }
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Ringkasan Kelas');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(studentRows), 'Per Siswa');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(detailRows), 'Riwayat Harian');

      const scope = classFilter !== 'all' ? classFilter : 'Semua_Kelas';
      const fileName = sanitizeFileName(`SPARK_Attendance_Report_${scope}.xlsx`);
      XLSX.writeFile(wb, fileName);
      toast.success('Berhasil mengunduh file Excel');
    } catch (error) {
      console.error(error);
      toast.error('Gagal mengekspor ke Excel');
    } finally {
      setExporting(null);
    }
  };

  const handleExportPdf = () => {
    setExporting('pdf');
    try {
      const { summaryRows } = buildExportRows();
      if (summaryRows.length === 0) {
        toast.error('Tidak ada data untuk diekspor');
        return;
      }

      const doc = new jsPDF({ orientation: 'landscape' });
      doc.setFontSize(18);
      doc.setTextColor(27, 42, 74);
      doc.text('LAPORAN ABSENSI SISWA', 148, 18, { align: 'center' });
      doc.setFontSize(10);
      doc.setTextColor(80, 80, 80);
      doc.text(`SPARK — SMA Presiden`, 148, 25, { align: 'center' });
      doc.text(`Periode: ${dateRangeLabel()}`, 148, 30, { align: 'center' });
      doc.text(`Dicetak: ${new Date().toLocaleDateString('id-ID')}`, 148, 35, { align: 'center' });
      if (classFilter !== 'all') doc.text(`Kelas: ${classFilter}`, 148, 40, { align: 'center' });

      autoTable(doc, {
        startY: 45,
        head: [['Kelas', 'Wali Kelas', 'Total Siswa', 'Hadir', 'Terlambat', 'Izin', 'Sakit', 'Alpha', 'Total', 'Hadir %']],
        body: summaryRows.map((r) => [
          r.Kelas, r['Wali Kelas'], r['Total Siswa'], r.Hadir, r.Terlambat, r.Izin, r.Sakit, r.Alpha, r['Total Catatan'], `${r['Tingkat Kehadiran (%)']}`,
        ]),
        styles: { fontSize: 8 },
        headStyles: { fillColor: [27, 42, 74] },
      });

      // Per-student detail, one section per class
      for (const cs of classStats) {
        const rows = (studentStatsByClass[cs.className] || []).filter(
          (st) => st.totalRecords > 0 || !search
        );
        if (rows.length === 0) continue;
        doc.addPage('a4', 'landscape');
        doc.setFontSize(13);
        doc.setTextColor(27, 42, 74);
        doc.text(`Kelas ${cs.className} — Wali Kelas: ${cs.waliKelas}`, 14, 16);
        doc.setFontSize(9);
        doc.setTextColor(80, 80, 80);
        doc.text(`Periode: ${dateRangeLabel()}`, 14, 22);
        autoTable(doc, {
          startY: 26,
          head: [['No', 'Nomor Induk', 'Nama Siswa', 'Hadir', 'Terlambat', 'Izin', 'Sakit', 'Alpha', 'Total', 'Hadir %']],
          body: rows.map((st, i) => [
            i + 1, st.nomorInduk, st.name, st.counts.hadir || 0, st.counts.terlambat || 0,
            st.counts.izin || 0, st.counts.sakit || 0, st.counts.alpha || 0,
            st.totalRecords, `${st.rate}`,
          ]),
          styles: { fontSize: 8 },
          headStyles: { fillColor: [27, 42, 74] },
        });
      }

      const scope = classFilter !== 'all' ? classFilter : 'Semua_Kelas';
      doc.save(sanitizeFileName(`SPARK_Attendance_Report_${scope}.pdf`));
      toast.success('Berhasil mengunduh file PDF');
    } catch (error) {
      console.error(error);
      toast.error('Gagal mengekspor ke PDF');
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1B2A4A] tracking-tight">Laporan Absensi</h1>
          <p className="text-slate-500">Ringkasan kehadiran siswa seluruh kelas</p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={handleExportExcel}
            disabled={exporting !== null || loading || classStats.length === 0}
          >
            <Download className="mr-2 h-4 w-4" />
            {exporting === 'excel' ? 'Mengunduh...' : 'Export Excel'}
          </Button>
          <Button
            variant="outline"
            onClick={handleExportPdf}
            disabled={exporting !== null || loading || classStats.length === 0}
          >
            <Download className="mr-2 h-4 w-4" />
            {exporting === 'pdf' ? 'Mengunduh...' : 'Export PDF'}
          </Button>
        </div>
      </div>

      <Card className="shadow-sm">
        <CardHeader className="pb-4 border-b bg-slate-50/50">
          <div className="flex flex-col lg:flex-row lg:items-end gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="start-date">Dari Tanggal</Label>
              <Input id="start-date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full sm:w-44 bg-white" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="end-date">Sampai Tanggal</Label>
              <Input id="end-date" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full sm:w-44 bg-white" />
            </div>
            <div className="space-y-1.5">
              <Label>Kelas</Label>
              <Select value={classFilter} onValueChange={(v) => setClassFilter(v || 'all')}>
                <SelectTrigger className="w-full sm:w-44 bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Kelas</SelectItem>
                  {classNames.map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v || 'all')}>
                <SelectTrigger className="w-full sm:w-44 bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Status</SelectItem>
                  {STATUS_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 flex-1">
              <Label htmlFor="search">Cari Siswa</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  id="search"
                  placeholder="Nama atau Nomor Induk"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 bg-white"
                />
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          {loading ? (
            <div className="text-center py-8 text-slate-500">Memuat data...</div>
          ) : classStats.length === 0 ? (
            <div className="text-center py-8 text-slate-500 flex flex-col items-center">
              <Info className="h-8 w-8 text-slate-300 mb-2" />
              <p>Tidak ada data absensi untuk filter yang dipilih.</p>
            </div>
          ) : (
            <>
              <p className="text-sm text-slate-500 mb-3">
                Periode: <span className="font-medium text-slate-700">{dateRangeLabel()}</span>
                {statusFilter !== 'all' && <> — Status: <span className="font-medium text-slate-700">{STATUS_LABEL[statusFilter]}</span></>}
              </p>
              <div className="rounded-md border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10"></TableHead>
                      <TableHead>Kelas</TableHead>
                      <TableHead>Wali Kelas</TableHead>
                      <TableHead className="text-center">Total Siswa</TableHead>
                      <TableHead className="text-center">Hadir</TableHead>
                      <TableHead className="text-center">Terlambat</TableHead>
                      <TableHead className="text-center">Izin</TableHead>
                      <TableHead className="text-center">Sakit</TableHead>
                      <TableHead className="text-center">Alpha</TableHead>
                      <TableHead className="text-center">Tingkat Kehadiran</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {classStats.map((cs) => {
                      const isOpen = expanded.has(cs.className);
                      const studentsInClass = studentStatsByClass[cs.className] || [];
                      return (
                        <Fragment key={cs.className}>
                          <TableRow className="cursor-pointer hover:bg-slate-50" onClick={() => toggleClass(cs.className)}>
                            <TableCell>
                              {isOpen ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
                            </TableCell>
                            <TableCell className="font-medium">{cs.className}</TableCell>
                            <TableCell>{cs.waliKelas}</TableCell>
                            <TableCell className="text-center">{cs.totalStudents}</TableCell>
                            <TableCell className="text-center text-green-600">{cs.counts.hadir || 0}</TableCell>
                            <TableCell className="text-center text-yellow-600">{cs.counts.terlambat || 0}</TableCell>
                            <TableCell className="text-center text-blue-600">{cs.counts.izin || 0}</TableCell>
                            <TableCell className="text-center text-orange-600">{cs.counts.sakit || 0}</TableCell>
                            <TableCell className="text-center text-red-600">{cs.counts.alpha || 0}</TableCell>
                            <TableCell className="text-center">
                              <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${cs.rate >= 90 ? 'bg-green-100 text-green-700' : cs.rate >= 75 ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-700'}`}>
                                {cs.rate}%
                              </span>
                            </TableCell>
                          </TableRow>
                          {isOpen && (
                            <TableRow className="bg-slate-50/60">
                              <TableCell colSpan={10} className="p-0">
                                <div className="px-6 py-4">
                                  {studentsInClass.length === 0 ? (
                                    <p className="text-sm text-slate-500 py-2">Tidak ada data absensi siswa untuk kelas ini pada filter saat ini.</p>
                                  ) : (
                                    <Table>
                                      <TableHeader>
                                        <TableRow>
                                          <TableHead className="w-10">No</TableHead>
                                          <TableHead>Nomor Induk</TableHead>
                                          <TableHead>Nama Siswa</TableHead>
                                          <TableHead className="text-center">Hadir</TableHead>
                                          <TableHead className="text-center">Terlambat</TableHead>
                                          <TableHead className="text-center">Izin</TableHead>
                                          <TableHead className="text-center">Sakit</TableHead>
                                          <TableHead className="text-center">Alpha</TableHead>
                                          <TableHead className="text-center">Total</TableHead>
                                          <TableHead className="text-center">Hadir %</TableHead>
                                        </TableRow>
                                      </TableHeader>
                                      <TableBody>
                                        {studentsInClass.map((st, i) => (
                                          <TableRow key={st.studentId}>
                                            <TableCell className="text-slate-500">{i + 1}</TableCell>
                                            <TableCell>{st.nomorInduk}</TableCell>
                                            <TableCell className="font-medium">{st.name}</TableCell>
                                            <TableCell className="text-center text-green-600">{st.counts.hadir || 0}</TableCell>
                                            <TableCell className="text-center text-yellow-600">{st.counts.terlambat || 0}</TableCell>
                                            <TableCell className="text-center text-blue-600">{st.counts.izin || 0}</TableCell>
                                            <TableCell className="text-center text-orange-600">{st.counts.sakit || 0}</TableCell>
                                            <TableCell className="text-center text-red-600">{st.counts.alpha || 0}</TableCell>
                                            <TableCell className="text-center">{st.totalRecords}</TableCell>
                                            <TableCell className="text-center font-medium">{st.rate}%</TableCell>
                                          </TableRow>
                                        ))}
                                      </TableBody>
                                    </Table>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          )}
                        </Fragment>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              <p className="mt-3 text-xs text-slate-400 flex items-center gap-1">
                <CalendarCheck className="h-3 w-3" />
                Tingkat kehadiran = (Hadir + Terlambat) / total catatan absensi. Klik baris kelas untuk melihat detail per siswa.
              </p>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
