# S.I.A. College – Holistic Student Progression & Institutional Analytics Portal

**The South Indian Association’s The S.I.A. College of Higher Education (Autonomous)**  
*Affiliated to University of Mumbai • Reaccredited B+ by NAAC • Dombivli East, Maharashtra, India*

## Features
- **All Educational Levels**: Supports **Junior College (11th & 12th Science/Commerce)**, **UG** (`B.Sc. IT`, `B.Sc. DS`, `B.Com.`, `B.Com. A&F`, `B.M.S.`), and **PG** (`M.Sc. IT`, `M.Com.`).
- **8 Holistic Dimensions (`A`–`H`)** with 5-point standardized rubric, `N/A` support, and transparent scoring (missing never treated as 0).
- **Strict Department-Wise Hierarchy & RBAC**: 9 roles (`Student`, `Faculty / Mentor`, `HOD / Department Coordinator`, `Examination Committee`, `IQAC Coordinator`, `Principal`, `Data Entry Operator`, `Administrator`, `Developer`).
- **16-Step Auditable Entire Student Progression Report** (`[FACT]` / `[CALCULATED]` / `[INFERENCE]`, HDI 0–100, strict JSON export & PDF print).
- **Direct Student CV / Resume Generator** (Academic Navy & Modern ATS templates, privacy toggle, HTML & PDF export).
- **18 IQAC Reports** with `.xlsx` / `.csv` / Print export, **Live CSV File Records** (`server/csv_records/`), **Evidence Repository**, **Intervention & Mentoring**, and **Bulk CSV/Excel Import + Backup/Restore**.

## Quick Start for Team Members
```powershell
# 1. Install backend & frontend dependencies
cd server; npm install
cd ../client; npm install; npm run build; cd ..

# 2. Run automated tests
npm test

# 3. Start the server (serves API + built frontend on http://localhost:4000)
npm start
```

## Demo Login Accounts (Default Password: `Sia@2026`)
- `admin` (Administrator)
- `principal` (Principal)
- `iqac` (IQAC Coordinator)
- `exam` (Examination Committee)
- `hod_it`, `hod_ds`, `hod_com`, `hod_bms`, `hod_jc` (Department HODs)
- `mentor_it`, `mentor_ds`, `mentor_com`, `mentor_bms`, `mentor_jc` (Department Mentors)
- `deo` (Data Entry Operator)
- `student` (Student `SIA24IT001`)
- `developer` (Developer / System Architect)
