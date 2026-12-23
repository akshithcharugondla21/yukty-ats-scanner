# ClearMatch ATS

Transparent, evidence-based ATS resume parser, weighted rubric scorer, Grammarly-style writing auditor, and clean single-column PDF/DOCX exporter built with **Next.js**, **TypeScript**, and **Tailwind CSS**.

> **Important:** `Estimated ClearMatch score — not an employer ATS result or hiring guarantee.` No resume can be guaranteed 100% across all commercial ATS platforms. ClearMatch ATS explains every score and deduction strictly from extracted evidence.

---

## Core Capabilities

- **Server-Side PDF & DOCX Parsing (`/api/analyze`)**
  - Validates file extensions, MIME types, size limits, binary magic signatures (`%PDF-`, `PK\x03\x04` + `word/document.xml`), corrupt archives, and encrypted/password-protected files.
  - Extracts selectable text, reading order, sections, bullets, hyperlinks, dates, and layout geometry (`pdfjs-dist` coordinate inspection for PDF; OOXML `w:pgSz`, `w:pgMar`, `w:sz`, `w:spacing`, `w:tbl`, `w:txbxContent`, `header*.xml`/`footer*.xml` inspection for DOCX).
  - Detects scanned/image-only PDFs, low text density, and garbled character encoding without pretending parsing succeeded.
  - Reports `"not measurable from this file"` when layout measurements cannot be obtained from the parser rather than inventing numbers.
- **Job Description Analyzer & Editable Requirements (`/api/parse-jd`)**
  - Extracts job title, seniority, fresher/internship acceptance, required skills (`weight=3`), preferred skills (`weight=2`), responsibilities (`weight=2`), soft skills (`weight=1`), education, and certifications.
  - Protects against false positives (`Java` vs `JavaScript`, `SQL` vs `NoSQL`, `AWS` vs `Azure`, `C` vs `C++`/`CI/CD`) and keyword stuffing.
  - Supports **Resume-Only Mode** when no JD is supplied: job-match categories are marked *Not evaluated* and remaining weights (Parsing `37.5`, Achievements `25`, Grammar `25`, Completeness `12.5`) renormalize to `100`.
- **Transparent Rubric v1.0.0 Scoring**
  1. ATS Parsing & Structure (`15`)
  2. Role / Title Alignment (`10`)
  3. Required / Preferred Skills & Keywords (`25`)
  4. Experience / Responsibility Relevance (`15`)
  5. Education & Credentials (`10`)
  6. Achievements / Evidence Quality (`10`)
  7. Grammar, Spelling & Readability (`10`)
  8. Completeness / Contact Consistency (`5`)
- **Grammarly-Style Review, Interactive Editor & Clean Export (`/api/export`)**
  - Flags spelling, fragments, date/hyphenation punctuation mismatches, weak verbs (`Used`, `Performed`), repetition, filler phrasing, and non-resume sections with exact locations and Action + Task + Method + Result prompts (never inventing metrics).
  - Accept, reject, or customize edits side-by-side while preserving original wording, re-score the updated draft, and export clean single-column ATS-friendly **PDF**, **DOCX**, or **Markdown Audit Report**.
- **Privacy & Retention Controls (`/api/scans`)**
  - Works out of the box with zero external API keys or database required.
  - Never logs resume contents, never uses uploads for model training, and includes delete/purge controls plus optional [supabase/schema.sql](./supabase/schema.sql) with Row-Level Security (RLS).

---

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Optional environment variables: copy `.env.example` to `.env.local`. All values are optional; deterministic parsing, scoring, and export work locally with zero keys.
3. Run unit & end-to-end tests:
   ```bash
   npm test
   ```
4. Type-check and build for production:
   ```bash
   npm run lint
   npm run build
   ```
5. Start development or production server:
   ```bash
   npm run dev
   # or
   npm run start
   ```

---

## Deployment (Vercel)

1. Push the repository to GitHub/GitLab/Bitbucket and import into Vercel.
2. Add any optional environment variables from `.env.example` (`AI_PROVIDER`, `OCR_MODE`, `MAX_UPLOAD_BYTES`, `SCAN_RETENTION_HOURS`, or Supabase credentials if persistence is desired).
3. Deploy — `next.config.ts` configures `serverExternalPackages: ['pdfjs-dist']` for Node.js serverless execution on Vercel.
