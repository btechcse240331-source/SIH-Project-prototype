# MahaSetu State Interoperability Platform

MahaSetu is a state-level citizen data interoperability and consent ledger platform prototype built for the Smart India Hackathon (SIH). It coordinates unified, secure, real-time data syncs, consent tracking, policy audits, and dynamic department onboardings across simulated government registries.

---

## Technical Stack
- **Frontend**: React, TypeScript, Tailwind CSS, Vite, Lucide React (Icons), i18next (Multilingual)
- **Backend**: Node.js, Express, TypeScript, MySQL (Database), JWT (Authentication), express-rate-limit

---

## Getting Started

### 1. Database Setup
1. Open MySQL Command Line or Workbench.
2. Create database:
   ```sql
   CREATE DATABASE mahasetu;
   ```
3. Run the schema seed script found at `database/schema.sql` to initialize tables:
   ```bash
   mysql -u root -p mahasetu < database/schema.sql
   ```

### 2. Environment Variables Configuration
Create a `.env` file inside the `backend/` directory:
```env
PORT=3001
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=Sarvesh@2007
DB_NAME=mahasetu
JWT_SECRET=super_secret_jwt_key_sih_mahasetu_2026
```

### 3. Install Dependencies
Run from the root monorepo directory:
```bash
npm install
```

### 4. Running Development Servers
Run the unified developer server script from the root monorepo directory:
```bash
npm run dev
```
- **Backend Address**: `http://localhost:3001/`
- **Frontend App**: `http://localhost:5173/` (or `http://localhost:5174/` if 5173 is cached)

---

## Seeding & Resetting Demo Data
To view the full capability of MahaSetu without clicking and creating records manually, log into the **Admin Portal** using:
- **Login ID**: `admin`
- **Password**: `admin123`

Click the **"Reset Demo Data"** button at the top of the Interoperability Dashboard. This will automatically seed 4 citizens with conflicting information (to demo fuzzy conflict checks), in-progress workflows, pending consent authorizations, and queued failed requests.

