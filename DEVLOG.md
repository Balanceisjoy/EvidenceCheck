# EvidenceCheck Development Log

## 2026-12-09

- The school approved the project plan.
- Teacher feedback was incorporated into the project plan.
- Mike has agreed to participate in the evaluation.
- David's participation in the evaluation is awaiting confirmation.
- Created the EvidenceCheck project folder.
- Installed and configured Codex.
- Created `AGENTS.md` and `README.md`.
- Created and verified `.gitignore`.
- Initialised the local Git repository on `main`.
- Created the EvidenceCheck GitHub repository and configured it as the `origin` remote.
- Reviewed the five initial project files against the approved project plan.
- Verified that the updated project plan includes all five additions requested in the teacher's feedback.
- **Current backlog item** — B01 – Project setup.
- No application code implemented yet.
- **Next step** — Make the initial commit and push.

## 2026-12-12

- Confirmed the initial commit `1d9137e` and the local tracking branch `origin/main`.
- **B01 – Project setup (in progress).** Created the frontend with Vite, React, JavaScript and plain CSS. The page displays only the EvidenceCheck heading and the subtitle “Independent Blockchain Evidence Verifier”.
- Used Node.js 24.21.0 and npm 11.19.0. Installed React 19.3.1, React DOM 19.3.1, Vite 8.4.2 and @vitejs/plugin-react 6.3.1. Generated the npm lockfile and documented local setup in the README.
- **Build passed.** `npm run build` generated the production files in `frontend/dist/`.
- **Startup passed on retry.** A temporary file lock (EBUSY) blocked the first startup check. The Vite development server then returned HTTP 200 for the root page, main.jsx, App.jsx and App.css on 127.0.0.1:5173. Stopped the server after testing.
- **Content check passed.** React's static rendering of App matched the expected heading and subtitle exactly.
- **Manual visual check passed.** The developer started the frontend locally and confirmed in the browser that the heading and subtitle displayed as expected.
- **Next step** — Continue B01 with minimal Node.js backend setup after approval.

### B01 – Local backend setup

- Started from a clean working tree. Added a JavaScript server using the built-in Node.js HTTP module and an `npm start` script. No external dependencies were installed.
- Bound the server to `127.0.0.1:3001` for local use only. The health check does not contact Etherscan or perform claim validation or verification.
- **Startup and syntax checks passed.** Tested with Node.js 24.21.0 and npm 11.19.0. From `backend/`, ran `node --check src/server.js` and `npm start`.
- **HTTP checks passed.** Verified that `GET /health` returned HTTP 200, `Content-Type: application/json` and exactly `{"status":"ok"}`. Both `GET /missing` and `POST /health` returned the expected HTTP 404. Stopped the test server and confirmed that the port no longer accepted connections.
- **Manual verification passed.** The developer started the backend locally, opened `http://127.0.0.1:3001/health` in a browser and confirmed that it displayed `{"status":"ok"}`.
- **Next step** — Confirm the remaining B01 tasks before starting B02 (Etherscan API V2 integration).

## 2026-12-16

- Prioritised B02 without closing B01. Started from a clean working tree at `3202ee0` on main, matching local origin/main.
- Added a standalone Mainnet transaction lookup using Node.js fetch, a 10-second timeout and a backend environment variable. Kept the example empty and confirmed Git ignores backend/.env. No dependencies or HTTP routes added.
- **Passed locally** on Node.js 24.21.0 from backend/ — `node --check src/etherscan.js` and ten temporary assertions using Node's strict assert module. Missing key rejected. A simulated TX1 lookup sent the expected V2 parameters and returned the matching object. Null returned null. HTTP 429, invalid JSON, provider status 0, JSON-RPC error, missing result, wrong hash and simulated network failure all raised errors without echoing the dummy key.
- **Initial local checks** — No API key was available yet. The README command with the empty example correctly stopped before fetch. Actual timeout behaviour was not timed.

### B02 – Live TX1 lookup

- Confirmed that Git ignores `backend/.env` and that the file is absent from the index.
- The first sandboxed request failed. The retry with network access passed using Node.js 24.21.0 from `backend/`, `--env-file=.env` and the existing `getTransactionByHash` function against Etherscan API V2 on Mainnet.
- Compared the following fields with TX1 in Appendix B of the approved project plan (page 9). All five matched. Compared hexadecimal identifiers case-insensitively and converted both quantities to decimal with `BigInt`.

| Field | Live response | Comparison with TX1 |
| --- | --- | --- |
| Hash | `0xb34bbd6f3b174394e2e3aee3e441270da85482a38c82ba6ed4f69364fa649c11` | Exact match |
| Sender | `0x4e5bc1cd2c421ecfef65395b3237f90a97178c55` | Same address |
| Recipient | `0xd97107064b8c7520aae6c6e6ca75bb2aa73b670d` | Same address |
| Value | `0x16345785d8a0000` | 100000000000000000 wei = 0.1 ETH |
| Block number | `0x181d6ab` | 25,286,315 |

**Still unverified** — Retrieve the transaction receipt to check execution status (expected success) and the block to check its timestamp (expected 2026-06-10 10:01:23 UTC). No receipt or block request was made. This lookup alone does not complete T01.
