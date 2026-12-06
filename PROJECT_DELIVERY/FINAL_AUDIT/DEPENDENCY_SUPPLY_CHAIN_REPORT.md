# Dependency & Supply-Chain Security Audit Report

**Files Audited**: `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.github/workflows/ci.yml`

---

## 1. Baseline vs. Post-Remediation Vulnerability Summary

| Severity | Baseline (`pnpm audit`) | Post-Remediation (`pnpm audit`) | Delta |
| :--- | :---: | :---: | :---: |
| **Critical** | **2** | **0** | `-2` |
| **High** | **9** | **0** | `-9` |
| **Moderate** | **11** | **0** | `-11` |
| **Low** | **1** | **0** | `-1` |
| **Total Advisories** | **23** | **0 (`No known vulnerabilities found`)** | **`-23` (100% eliminated)** |

---

## 2. Supply-Chain Remediations Applied

### 2.1 `vitest` / `tinypool` / `@vitest/mocker` (`VULN-01` — Critical)
- **Baseline**: `vitest@^3.2.4` resolved `vitest@3.2.7`, `@vitest/mocker@3.2.7`, and `tinypool@1.1.1` (2 Critical RCE Prototype Pollution advisories `GHSA-5gmw-xhrv-c9v3`, `GHSA-85c8-ppgw-ccpr` + 3 Moderate advisories).
- **Remediation**: Upgraded `vitest` to `^4.1.12` (resolved `4.1.12`), eliminating `tinypool@1.1.1` and all 5 advisories.

### 2.2 `react-router` (`VULN-02` — High)
- **Baseline**: `react-router@7.13.1` carried 18 advisories (9 High, 8 Moderate, 1 Low), including `turbo-stream` prototype pollution / RCE, ReDoS, open redirects, and XSS edge cases.
- **Remediation**: Upgraded `react-router` to `^7.18.7` (resolved `7.18.7`), eliminating all 18 advisories.

### 2.3 Unused Runtime Dependencies & Deprecated Packages Removed
- **Removed unused runtime packages** (verified `0` imports across `src/`):
  - `@hookform/resolvers`
  - `react-hook-form`
  - `clsx`
  - `tailwind-merge`
- **Replaced deprecated test matcher version**:
  - Replaced deprecated `@testing-library/jest-dom@^6.10.0` with non-deprecated `6.9.1` and added explicit peer dependency `@testing-library/dom@^10.4.0`.

### 2.4 Build Script & Lockfile Governance
- `pnpm-workspace.yaml` restricts native/postinstall build scripts via `allowBuilds: { esbuild: true }` rather than allowing arbitrary postinstall scripts across transitive npm packages.
- All production dependencies (`@supabase/supabase-js@^2.101.1`, `@tanstack/react-query@^5.90.12`, `lucide-react@^1.16.0`, `motion@^12.23.24`, `pdfjs-dist@^5.4.296`, `react@^19.2.3`, `react-dom@^19.2.3`, `react-router@^7.18.7`, `zod@^4.1.12`) are actively used and free of known CVEs.
