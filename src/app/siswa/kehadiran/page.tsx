'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Info } from 'lucide-react';
import { toast } from 'sonner';

const STATUS_META: Record<string, { label: string; color: string; bg: string }> = {
  hadir: { label: 'Hadir', color: 'text-green-700', bg: 'bg-green-100' },
  terlambat: { label: 'Terlambat', color: 'text-yellow-700', bg: 'bg-yellow-100' },
  izin: { label: 'Izin', color: 'text-blue-700', bg: 'bg-blue-100' },
  sakit: { label: 'Sakit', color: 'text-orange-700', bg: 'bg-orange-100' },
  alpha: { label: 'Alpha', color: 'text-red-700', bg: 'bg-red-100' },
};

type AttendanceRecord = {
  id: number;
  class_name: string;
  attendance_date: string;
  status: keyof typeof STATUS_META;
};

function formatDateID(dateString: string) {
  return new Date(dateString).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export default function KehadiranPage() {
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/attendance?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) throw new Error('Gagal memuat data kehadiran');
        const data: AttendanceRecord[] = await res.json();
        if (!cancelled) setRecords(data);
      } catch (error) {
        if (!cancelled) {
          console.error(error);
          toast.error(error instanceof Error ? error.message : 'Gagal memuat data kehadiran');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = records.filter((r) => {
    if (startDate && r.attendance_date < startDate) return false;
    if (endDate && r.attendance_date > endDate) return false;
    return true;
  });

  const counts = filtered.reduce(
    (acc, r) => {
      acc[r.status] = (acc[r.status] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );
  const total = filtered.length;
  // Hadir + Terlambat count toward the attendance rate
  const presentCount = (counts.hadir || 0) + (counts.terlambat || 0);
  const rate = total > 0 ? Math.round((presentCount / total) * 100) : 0;

  const summaryCards = [
    { key: 'hadir', label: 'Hadir' },
    { key: 'terlambat', label: 'Terlambat' },
    { key: 'izin', label: 'Izin' },
    { key: 'sakit', label: 'Sakit' },
    { key: 'alpha', label: 'Alpha' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1B2A4A] tracking-tight">Kehadiran Saya</h1>
        <p className="text-slate-500">Riwayat kehadiran Anda di sekolah</p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {summaryCards.map((card) => {
          const meta = STATUS_META[card.key];
          return (
            <Card key={card.key} className="shadow-sm">
              <CardContent className="pt-4 pb-4 text-center">
                <p className={`text-2xl font-bold ${meta.color}`}>{counts[card.key] || 0}</p>
                <p className="text-xs text-slate-500 mt-1">{card.label}</p>
              </CardContent>
            </Card>
          );
        })}
        <Card className="shadow-sm">
          <CardContent className="pt-4 pb-4 text-center">
            <p className="text-2xl font-bold text-[#1B2A4A]">{rate}%</p>
            <p className="text-xs text-slate-500 mt-1">Tingkat Kehadiran</p>
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-sm">
        <CardHeader className="pb-4 border-b bg-slate-50/50">
          <div className="flex flex-col sm:flex-row sm:items-end gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="start-date">Dari Tanggal</Label>
              <Input
                id="start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full sm:w-44 bg-white"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="end-date">Sampai Tanggal</Label>
              <Input
                id="end-date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full sm:w-44 bg-white"
              />
            </div>
            {(startDate || endDate) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setStartDate('');
                  setEndDate('');
                }}
              >
                Reset
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          {loading ? (
            <div className="text-center py-8 text-slate-500">Memuat data...</div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-8 text-slate-500 flex flex-col items-center">
              <Info className="h-8 w-8 text-slate-300 mb-2" />
              <p>
                {records.length === 0
                  ? 'Belum ada data kehadiran untuk Anda.'
                  : 'Tidak ada data kehadiran pada rentang tanggal ini.'}
              </p>
            </div>
          ) : (
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">No</TableHead>
                    <TableHead>Tanggal</TableHead>
                    <TableHead>Kelas</TableHead>
                    <TableHead className="w-40">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((record, index) => {
                    const meta = STATUS_META[record.status] || {
                      label: record.status,
                      color: 'text-slate-600',
                      bg: 'bg-slate-100',
                    };
                    return (
                      <TableRow key={record.id}>
                        <TableCell className="text-slate-500">{index + 1}</TableCell>
                        <TableCell>{formatDateID(record.attendance_date)}</TableCell>
                        <TableCell>{record.class_name}</TableCell>
                        <TableCell>
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.bg} ${meta.color}`}
                          >
                            {meta.label}
                          </span>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
          {!loading && filtered.length > 0 && (
            <p className="mt-3 text-xs text-slate-400">
              Menampilkan {filtered.length} dari {records.length} data kehadiran.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
