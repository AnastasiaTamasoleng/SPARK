'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { getPointStatus } from '@/lib/utils';
import { AlertTriangle, TrendingUp } from 'lucide-react';

const STORAGE_KEY = 'spark-critical-alert-shown';

type StudentProfile = {
  id: number;
  name: string;
  total_points?: number;
  initial_points?: number;
};

export function CriticalPointAlert() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [profile, setProfile] = useState<StudentProfile | null>(null);

  useEffect(() => {
    let cancelled = false;

    const checkStatus = async () => {
      try {
        const res = await fetch(`/api/auth/me?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data: StudentProfile = await res.json();
        if (cancelled) return;

        const points = data.total_points ?? data.initial_points ?? 100;
        const { status } = getPointStatus(points);
        if (status !== 'critical') return;
        if (typeof window === 'undefined') return;
        if (sessionStorage.getItem(STORAGE_KEY) === '1') return;

        setProfile(data);
        sessionStorage.setItem(STORAGE_KEY, '1');
        setOpen(true);
      } catch {
        // Silently ignore - alert must never break the dashboard
      }
    };

    checkStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!profile) return null;

  const points = profile.total_points ?? profile.initial_points ?? 100;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md border-red-100">
        <DialogHeader className="items-center text-center">
          <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-red-100">
            <AlertTriangle className="h-7 w-7 text-red-500" />
          </div>
          <DialogTitle className="text-xl text-[#1B2A4A]">
            Hai, {profile.name}!
          </DialogTitle>
          <DialogDescription className="text-base text-slate-600">
            Poin kamu saat ini berada di status{' '}
            <span className="font-semibold text-red-600">Critical</span>.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-lg border border-red-100 bg-red-50 p-4 text-center">
          <p className="text-sm text-slate-500">Poin Kamu Sekarang</p>
          <p className="text-4xl font-extrabold text-red-600">{points}</p>
          <p className="mt-1 text-sm font-medium text-red-700">
            Status: Critical (&lt; 60 poin)
          </p>
        </div>

        <p className="text-center text-sm text-slate-600">
          Jangan khawatir — ini saatnya mulai memperbaiki diri! Setiap reward
          yang kamu dapatkan akan menaikkan poinmu kembali.
        </p>

        <DialogFooter className="flex-col gap-2 sm:flex-col">
          <Button
            className="w-full bg-[#1B2A4A] text-white hover:bg-[#2A3F6E]"
            onClick={() => {
              setOpen(false);
              router.push('/siswa');
            }}
          >
            <TrendingUp className="mr-2 h-4 w-4" />
            Lihat Poin Saya
          </Button>
          <Button variant="outline" className="w-full" onClick={() => setOpen(false)}>
            Mengerti, Terima Kasih
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export const CRITICAL_ALERT_STORAGE_KEY = STORAGE_KEY;
