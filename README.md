# SPARK — Student Progress & Reward Keeper

![CI](https://github.com/malvintanurjaya168-lab/SPARK/actions/workflows/ci.yml/badge.svg?branch=main)
![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-green?logo=supabase)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker)

A discipline-and-achievement tracking system for **SMA Presiden**. Teachers, dormitory supervisors, and the student affairs office (*Kesiswaan*) log what students do — good or bad. Every student gets a live **point score** and a status badge.

> **The app UI is in Bahasa Indonesia**, because that's who uses it. This README is in English so the rest of the internet can enjoy the journey too.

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

Everyone starts with **100 points**. After that, it's up to you.

| Score | Status | Description |
|-------|--------|-------------|
| 85 – 100 | **Excellent** | Teacher's pet. Possibly a saint. |
| 75 – 84 | **Good** | Solid citizen. Occasionally late. |
| 60 – 74 | **Warning** | Someone has been noticed. |
| < 60 | **Critical** | The badge literally **pulses red**. We're not subtle. |

### Sample Scoreboard (defaults from `database-schema.sql`)

**Violations (a.k.a. "the regrets") — where you lose points:**
- Late to school — *ringan* (light)
- Incomplete uniform — *ringan* (light)
- Skipping class — *sedang* (medium)
- Smoking on campus — *berat* (heavy)
- Fighting — *berat* (heavy)
- Stealing — *berat* (heavy)

**Rewards (a.k.a. "the redemption arc") — where you gain points:**
- Joining an extracurricular
- Keeping the classroom clean
- Helping a friend
- Joining a school competition
- Class champion
- Winning a district/city-level competition

> Math check: stealing (−20) costs you ten successful rounds of "Keeping the classroom clean". Choose wisely.

All categories are editable by Kesiswaan in the app, so the numbers above are just the starting lineup.

---

## Roles

SPARK has four roles, and the middleware keeps each one in its own lane. Try to wander into `/kesiswaan` as a student and you'll be bounced back to the login page.

| Role | Description |
|------|-------------|
| `siswa` | **Students** — View their own score, history, profile, and the reward catalog |
| `guru` | **Teachers** — Access logged journal entries and browse records; *wali kelas* can also check on their homeroom class |
| `kesiswaan` | **Student Affairs (the final boss)** — Everything: validate points, manage categories, users, semesters, rankings, and reports |
| `admin_pembina_asrama` | **Dormitory Supervisors** — Log dorm incidents and view dorm reports. They know who's up at 2 AM. |

---

## Features

- **Dashboards for every role**, with Recharts charts breaking things down by location (school / dorm / outside)
- **Point input** — log a violation or reward in a few clicks
- **Validation workflow** — entries can be submitted as *pending* requests, then **approved** or **rejected (with a reason)** by Kesiswaan. Democracy, but with paperwork.
- **Student rankings (*Peringkat*)** — public leaderboard
- **Location tracking** — every entry is tagged `sekolah`, `asrama`, or `luar`
- **Semesters** — one active semester at a time (enforced by the database, no cheating)
- **Bulk import** of users from Excel — because nobody wants to type 800 students by hand
- **Export to Excel & PDF** — class reports, charts, and individual student reports, ready to hand to a parent who "had no idea"
- **First-login password setup** — accounts are created by the school; students set their own password the first time they sign in (bcrypt-hashed, JWT session cookie)
- **Interactive particle background** — because a disciplinary system should at least look cool
- **Keep-alive endpoint** (`/api/keep-alive`) — pokes Supabase so the free-tier database doesn't nap

---

## Tech Stack

| Category | Technologies |
|----------|-------------|
| Framework | **Next.js 16** (App Router, Turbopack) + **React 19** + **TypeScript 5** |
| Styling | **Tailwind CSS 4**, **shadcn/ui**, Lucide Icons, Sonner Toasts |
| Database | **Supabase** (PostgreSQL) |
| Auth | `bcryptjs` + `jose` / `jsonwebtoken`, role-based middleware |
| Charts | **Recharts** |
| Reports | `jspdf`, `jspdf-autotable`, `html2canvas`, `xlsx` |
| CI/CD | **GitHub Actions** (`.github/workflows/ci.yml`) |
| Containers | **Docker** (`node:20-alpine`) |
| Deployment | **Vercel** |

---

## Getting Started Locally (Without Docker)

**Requirements:** Node.js ≥ 20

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

Then run:

```bash
npm run dev      # Development server → http://localhost:3000
npm run build    # Production build
npm start        # Run production server
npm run lint     # ESLint check
```

---

## Getting Started with Docker Desktop

### 1. Prerequisites & Tested Versions
- **Docker Desktop:** v24.0.0 or newer (must be **running**)
- **Docker Engine:** Tested with Linux containers (Docker Desktop's default mode)
- **Git:** v2.x

### 2. Setup & Configuration

**2.1. Clone the repository**
```bash
git clone https://github.com/malvintanurjaya168-lab/SPARK.git
cd SPARK
```

**2.2. Get the environment file**

The app needs a `.env` file with the Supabase credentials. For security reasons it is not stored in the repository — please **ask the code owner directly for the `.env` file**. Place it in the root directory of the project (the same folder as the `Dockerfile`).

### 3. Build the Docker Image
```bash
docker build -t isapmd/spark:week6 .
```
The first build downloads the base image and installs dependencies, so it can take a few minutes. Confirm the image exists:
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
| Port mapping | 3000 (Host) → 3000 (Container) |
| Container name | `spark-container` |
| Base image | `node:20-alpine` |

### 5. Verify the Application

**5.1. Check that the container is running**
```bash
docker ps
```
`spark-container` should be listed with status `Up ...` and ports `0.0.0.0:3000->3000/tcp`.

**5.2. Check the logs for errors**
```bash
docker logs spark-container
```

**5.3. Verify functionality in the browser**
1. Open http://localhost:3000 — you'll be redirected to the login page.
2. Log in using the **Login / Masuk** button.
3. Confirm you reach your role dashboard (Portal Kesiswaan, Guru, Siswa, or Admin Pembina Asrama) and that student data loads properly.

**5.4. (Optional) Quick database check from the terminal**
```bash
curl http://localhost:3000/api/keep-alive
```
Expected response: `{"status":"active","message":"SPARK Database is awake", ...}`

### 6. Viewing Logs
```bash
# Print all logs
docker logs spark-container

# Follow logs live (Ctrl+C to stop)
docker logs -f spark-container

# Show only the last 100 lines
docker logs --tail 100 spark-container
```
You can also open **Docker Desktop → Containers → spark-container → Logs**.

### 7. Stopping & Cleaning Up
```bash
# Stop the container
docker stop spark-container

# Start it again later (no rebuild needed)
docker start spark-container

# Remove the container (required before re-running with the same name)
docker rm spark-container

# Remove the image (optional, frees disk space)
docker rmi isapmd/spark:week6
```

**Rebuild after code changes:**
```bash
docker stop spark-container && docker rm spark-container
docker build -t isapmd/spark:week6 .
docker run -d --name spark-container -p 3000:3000 --env-file .env isapmd/spark:week6
```

### 8. Troubleshooting

| Problem | Cause | Fix |
|---------|-------|-----|
| `Cannot connect to the Docker daemon` | Docker Desktop isn't running | Start Docker Desktop, wait until *Engine running*, then retry |
| `no matching manifest` (Windows) | Docker is in Windows containers mode | Right-click Docker tray → **Switch to Linux containers** |
| `port is already allocated` | Another app is using port 3000 | Stop that app, or use `-p 3001:3000` and open http://localhost:3001 |
| `The container name "/spark-container" is already in use` | Old container still exists | Run `docker rm -f spark-container`, then re-run |
| `.env file not found` | File is missing or wrong folder | Get `.env` from code owner, place in project root |
| Container exits immediately | `.env` is empty or missing variables | Ensure `.env` has all three Supabase variables |
| Login fails | Wrong/expired Supabase credentials | Confirm credentials with code owner, recreate container |
| `.env` values ignored | `docker --env-file` keeps quotes | Use `KEY=value` without quotes |
| Changed `.env` but nothing changed | Env vars only read on container creation | `docker rm -f spark-container`, then re-run |
| `docker build` fails installing packages | Network issue or stale cache | Retry with `docker build --no-cache -t isapmd/spark:week6 .` |
| Page doesn't load but container is `Up` | App is still starting | Wait a few seconds, watch `docker logs -f spark-container`, then refresh |
| Need to inspect inside the container | — | `docker exec -it spark-container sh` (type `exit` to leave) |

### 9. Tutorial — Docker Run Video
[Watch on Google Drive](https://drive.google.com/drive/folders/1DiRrfVDaAFAR-B0OLjsdVu35ZMnqKOtf?hl=ID)

---

## CI/CD Pipeline

Every push or pull request to `main` automatically triggers the **SPARK CI Pipeline** via GitHub Actions:

| Step | Description |
|------|-------------|
| ✅ Checkout Repository | Fetch source code |
| ✅ Use Node.js (20.x & 22.x) | Matrix build for compatibility |
| ✅ Install Dependencies | `npm ci` |
| ✅ TypeScript Type Check | `npx tsc --noEmit` — zero errors required |
| ✅ Build Production Bundle | `npm run build` — all 44 routes compiled |
| ✅ Verify Application Startup & Health | Starts the server and hits `/api/keep-alive` |

View live pipeline runs: [GitHub Actions → SPARK CI Pipeline](https://github.com/malvintanurjaya168-lab/SPARK/actions)

---

## Live Application

> 🚀 Deployed on **Vercel** — [https://spark-psi-five.vercel.app](https://spark-psi-five.vercel.app)

---

**Built with ☕, caffeine-fueled determination, and a healthy fear of spreadsheets — for SMA Presiden.**

*Stay curious. Stay disciplined. Stay above 60 points.*
