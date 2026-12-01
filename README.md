# SPARK — Student Progress & Reward Keeper

![CI](https://github.com/malvintanurjaya168-lab/SPARK/actions/workflows/ci.yml/badge.svg?branch=main)
![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-green?logo=supabase)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker)

SPARK is a discipline and achievement tracking system built for **SMA Presiden**. Teachers, dorm supervisors, and the student affairs office (*Kesiswaan*) log what students do — good or bad. Every student gets a live point score and a colored status badge.

The app UI is in Bahasa Indonesia, since that's who uses it daily. This README is in English.

---

## Table of Contents

1. [The Rules](#the-rules)
2. [Roles](#roles)
3. [Features](#features)
4. [Tech Stack](#tech-stack)
5. [Getting Started Locally](#getting-started-locally-without-docker)
6. [Getting Started with Docker](#getting-started-with-docker-desktop)
7. [CI/CD Pipeline](#cicd-pipeline)
8. [Live Application](#live-application)

---

## The Rules

Everyone starts at **100 points**. What happens next is entirely up to the student.

| Score | Status | What it means |
|-------|--------|----------------|
| 85 – 100 | **Excellent** | Doing great. Keep it up. |
| 75 – 84 | **Good** | Solid. Minor slips here and there. |
| 60 – 74 | **Warning** | Getting noticed for the wrong reasons. |
| < 60 | **Critical** | The badge pulses red. It's hard to miss. |

### Default categories (from `database-schema.sql`)

**Violations — where points go down:**
- Late to school — *ringan* (minor)
- Incomplete uniform — *ringan* (minor)
- Skipping class — *sedang* (moderate)
- Smoking on campus — *berat* (major)
- Fighting — *berat* (major)
- Stealing — *berat* (major)

**Rewards — where points come back:**
- Joining an extracurricular
- Keeping the classroom clean
- Helping a friend
- Joining a school competition
- Class champion
- Winning at district/city level

For reference: stealing (−20) costs the same as ten rounds of "keeping the classroom clean" (+2 each). The math is simple; the choices are not.

Kesiswaan can edit all categories directly in the app, so the defaults above are just the starting point.

---

## Roles

SPARK has four roles, and the middleware strictly keeps each one in their own lane. Try accessing `/kesiswaan` as a student and you'll be redirected back to login.

| Role | Access |
|------|--------|
| `siswa` | View their own score, history, profile, and the reward catalog |
| `guru` | Log journal entries, browse records; *wali kelas* can also check on their homeroom class |
| `kesiswaan` | Full access — validate points, manage categories, users, semesters, rankings, and reports |
| `admin_pembina_asrama` | Log dorm incidents and view dorm reports |

---

## Features

- **Role-based dashboards** with Recharts visualizations broken down by location (school / dorm / outside)
- **Point input** — log a violation or reward in a few clicks
- **Validation workflow** — entries go through *pending → approved/rejected* by Kesiswaan, with reasons on rejections
- **Attendance management (*Absensi & Kehadiran*)** — teachers record class attendance (`/guru/absensi`) with automatic `-2` point requests for *alpha* absences, students view their attendance history (`/siswa/kehadiran`), and Kesiswaan gets full attendance summaries with PDF/Excel exports (`/kesiswaan/absensi`)
- **Critical point alert** — students with Critical status (< 60 points) receive a popup warning once per login session
- **Student rankings** (*Peringkat*) — a live leaderboard across the school
- **Location tagging** — every entry is tagged `sekolah`, `asrama`, or `luar`
- **Semester management** — one active semester at a time, enforced at the database level
- **Bulk user import** from Excel — no one wants to type 800 students manually
- **Export to Excel & PDF** — class reports, charts, and individual student reports
- **First-login password setup** — accounts are created by the school; students set their own password on first sign-in (bcrypt + JWT session cookie)
- **Interactive particle background** — because even a disciplinary system deserves a nice UI
- **Keep-alive endpoint** (`/api/keep-alive`) — pings Supabase periodically so the free-tier database stays awake

---

## Tech Stack

| Category | Technologies |
|----------|-------------|
| Framework | Next.js 16 (App Router, Turbopack) + React 19 + TypeScript 5 |
| Styling | Tailwind CSS 4, shadcn/ui, Lucide Icons, Sonner Toasts |
| Database | Supabase (PostgreSQL) |
| Auth | bcryptjs + jose / jsonwebtoken, role-based middleware |
| Charts | Recharts |
| Reports | jspdf, jspdf-autotable, html2canvas, xlsx |
| CI/CD | GitHub Actions (`.github/workflows/ci.yml`) |
| Containers | Docker (`node:20-alpine`) |
| Deployment | Vercel |

---

## Getting Started Locally (Without Docker)

**Requirement:** Node.js ≥ 20

```bash
git clone https://github.com/malvintanurjaya168-lab/SPARK.git
cd SPARK
npm install
```

Create a `.env` file in the project root with your Supabase credentials:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
```

Ask the code owner for the actual values — they're not stored in the repo for obvious reasons.

Then:

```bash
npm run dev      # Dev server at http://localhost:3000
npm run build    # Production build
npm start        # Run production build
npm run lint     # ESLint check
```

---

## Getting Started with Docker Desktop

### 1. Prerequisites

- **Docker Desktop** v24.0.0 or newer (must be **running**)
- **Docker Engine** in Linux containers mode (Docker Desktop's default)
- **Git** v2.x

### 2. Clone & Configure

```bash
git clone https://github.com/malvintanurjaya168-lab/SPARK.git
cd SPARK
```

Place the `.env` file (from the code owner) in the project root — same folder as the `Dockerfile`.

### 3. Build the Image

```bash
docker build -t isapmd/spark:week6 .
```

The first build takes a few minutes (downloading base image + installing deps). Verify it worked:

```bash
docker images isapmd/spark
```

### 4. Run the Container

```bash
docker run -d --name spark-container -p 3000:3000 --env-file .env isapmd/spark:week6
```

| Detail | Value |
|--------|-------|
| App URL | http://localhost:3000 |
| Port mapping | 3000 (host) → 3000 (container) |
| Container name | `spark-container` |
| Base image | `node:20-alpine` |

### 5. Verify It's Working

```bash
# Is it running?
docker ps

# Any errors?
docker logs spark-container

# Quick database ping
curl http://localhost:3000/api/keep-alive
# Expected: {"status":"active","message":"SPARK Database is awake", ...}
```

Then open http://localhost:3000, log in, and confirm you land on the right role dashboard.

### 6. Viewing Logs

```bash
docker logs spark-container          # All logs
docker logs -f spark-container       # Follow live (Ctrl+C to stop)
docker logs --tail 100 spark-container  # Last 100 lines
```

Or use **Docker Desktop → Containers → spark-container → Logs**.

### 7. Stopping & Cleaning Up

```bash
docker stop spark-container    # Stop
docker start spark-container   # Start again (no rebuild needed)
docker rm spark-container      # Remove container
docker rmi isapmd/spark:week6  # Remove image (frees disk space)
```

**After code changes — rebuild:**
```bash
docker stop spark-container && docker rm spark-container
docker build -t isapmd/spark:week6 .
docker run -d --name spark-container -p 3000:3000 --env-file .env isapmd/spark:week6
```

### 8. Troubleshooting

| Problem | Likely cause | Fix |
|---------|--------------|-----|
| `Cannot connect to the Docker daemon` | Docker Desktop isn't running | Start Docker Desktop, wait for *Engine running* |
| `no matching manifest` on Windows | Docker is in Windows containers mode | Right-click Docker tray → **Switch to Linux containers** |
| `port is already allocated` | Something else is on port 3000 | Stop that process, or use `-p 3001:3000` |
| `container name already in use` | Old container wasn't removed | `docker rm -f spark-container` then re-run |
| `.env file not found` | Wrong folder or file missing | Put `.env` in the project root, run from there |
| Container exits immediately | `.env` is missing or incomplete | Make sure all three Supabase variables are present |
| Login fails | Wrong or expired credentials | Verify with the code owner, recreate the container |
| `.env` values seem broken | `docker --env-file` keeps quotes literally | Use `KEY=value` without quotes |
| Changed `.env` but no effect | Env vars are only read on container creation | `docker rm -f spark-container` then re-run |
| `docker build` fails mid-way | Network or cache issue | `docker build --no-cache -t isapmd/spark:week6 .` |
| Page won't load but container is `Up` | App is still starting | Wait a few seconds, watch `docker logs -f spark-container` |
| Need to poke around inside | — | `docker exec -it spark-container sh` (type `exit` to leave) |

### 9. Docker Run Tutorial

[Watch on Google Drive](https://drive.google.com/drive/folders/1DiRrfVDaAFAR-B0OLjsdVu35ZMnqKOtf?hl=ID)

---

## CI/CD Pipeline

Every push or pull request to `main` runs the **SPARK CI Pipeline** automatically via GitHub Actions. It runs on both Node.js 20.x and 22.x to stay ahead of compatibility issues.

| Step | What it does |
|------|-------------|
| Checkout Repository | Pull the latest code |
| Install Dependencies | `npm ci` — clean install, no surprises |
| TypeScript Type Check | `npx tsc --noEmit` — must pass with zero errors |
| Build Production Bundle | `npm run build` — all 44 routes compiled |
| Verify Startup & Health | Starts the server and hits `/api/keep-alive` |

→ [View pipeline runs on GitHub Actions](https://github.com/malvintanurjaya168-lab/SPARK/actions)

---

## Live Application

Deployed on **Vercel** → [https://spark-rho-seven.vercel.app](https://spark-rho-seven.vercel.app)

---

*Built for SMA Presiden. Stay curious, stay disciplined, and please stay above 60 points.*
