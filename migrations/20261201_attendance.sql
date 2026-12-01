-- SPARK Attendance Module
-- Adds a single attendances table keyed to the existing users.kelas / users.wali_kelas
-- class-name convention (same model already used by /api/export and the Wali Kelas page).

SET search_path TO public;

CREATE TABLE IF NOT EXISTS public.attendances (
    id BIGSERIAL PRIMARY KEY,
    student_id BIGINT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    class_name TEXT NOT NULL,
    attendance_date DATE NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('hadir', 'terlambat', 'izin', 'sakit', 'alpha')),
    recorded_by BIGINT REFERENCES public.users(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    -- One attendance record per student per day
    CONSTRAINT attendances_student_date_unique UNIQUE (student_id, attendance_date)
);

CREATE INDEX IF NOT EXISTS idx_attendances_class_date ON public.attendances(class_name, attendance_date);
CREATE INDEX IF NOT EXISTS idx_attendances_student_date ON public.attendances(student_id, attendance_date DESC);
CREATE INDEX IF NOT EXISTS idx_attendances_date ON public.attendances(attendance_date);
