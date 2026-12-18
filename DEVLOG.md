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

The initial transaction lookup did not include a receipt or block request.

### B02 – Receipt and block timestamp

- Started from a clean working tree at `6360b22`. Shared request handling and hash checks across the backend lookups. Added receipt retrieval and UTC block time retrieval without new dependencies.
- **Offline pass** — From backend/ on Node.js 24.21.0, ran `node --check src/etherscan.js` and `node --test --test-isolation=none test/etherscan.test.js`. All five tests passed. Simulations covered both execution statuses, UTC conversion, pending and missing data, mismatched identifiers, incomplete responses, out-of-range time, JSON-RPC errors and HTTP 429.
- **Live pass** — The first sandboxed request failed. Retried with network access using the existing backend environment. TX1 and its receipt agreed on block number `0x181d6ab` (25,286,315) and block hash. The receipt transaction hash matched TX1 and the returned block number matched the requested number.

| Appendix B field | Expected | Observed | Result |
| --- | --- | --- | --- |
| Execution | Success | `0x1` | Pass |
| Block time | 10 June 2026, 10:01:23 UTC | `2026-06-10T10:01:23.000Z` | Pass |

**Limitations and next step** — Only TX1 was tested live. Pending, failed execution and provider errors were simulated. The live test compared transaction and receipt block hashes separately from the lookup functions. The block lookup checks the number only. Review cross-response consistency and independent chain ID checks before closing B02. No claim classification or T01 end-to-end test was performed.

### B02 – Mainnet and identifier consistency

- Added `getTransactionData(hash)` to link transaction, receipt and block using three requests. Reused the block lookup and UTC conversion. Checked the requested hash, block hashes, block numbers, transaction indices and the hash at the reported position in the block.
- Required Mainnet on every request and a returned Mainnet chain ID on mined transactions. Checked receipt and block chain IDs when present. Etherscan does not guarantee these two fields. Transactions missing a required chain ID are rejected. Linked responses from one provider cannot independently establish chain identity or finality.
- **Offline pass** — Node.js 24.21.0, from backend/, `node --check src/etherscan.js` and `node --test --test-isolation=none test/etherscan.test.js`. All 21 tests passed. New cases include wrong and missing identifiers, wrong chain, wrong block position, pending data, failed execution and rate limiting with HTTP 200.
- **Live pass** — The sandbox request failed. The retry with network access passed all three lookups. TX1 matched Appendix B on hash, sender, recipient, 0.1 ETH, block 25,286,315, status `0x1` and `2026-06-10T10:01:23.000Z`. The transaction reported chain ID `0x1`. Both indices were `0x61` (97), and the list contained TX1 there. All three block hashes matched `0xda3670ce10995fee3ab9fd30a43bf023b0279ab0eb55a6b0d20cb606eee733c5`.
- **Assessment** — B02 retrieval requirements on page 7 are met within Etherscan's documented data. Pending and unavailable results stop retrieval. Provider failures, rate limits and inconsistent records raise errors without classifying claims. Only TX1 was tested live. No automatic retries or timed timeout test. T01 remains untested end to end.

### B02 – Technical completion review

- **Technically complete** within the documented API limitations. Reviewed the implementation against the mandatory B02 requirements. Repeated the syntax check and all 21 offline tests successfully. Checked the recorded TX1 results against the previous live run without making new API requests.
- **Next backlog item — B03 – Input and validation.**

## 2026-12-17

### B03 – Input and validation

- Started from a clean working tree at `279b548`. Reviewed the claim types, input rules and Appendix B. Added a React form with conditional token and two-step fields, field-level errors and local validation. No new dependencies, backend requests or claim decisions.
- Used decimal strings for positive amounts, with up to 18 decimal places for ETH. Token-specific precision remains for B05. Checked 20-byte address and 32-byte hash formats, distinct sequence hashes and a shared UTC interval with an inclusive start and exclusive end. Allowed A and C to match as in TX1 and TX3.
- **Passed** on Node.js 24.21.0 from frontend/ — `node --test --test-isolation=none test/validation.test.js` passed all 10 tests, including malformed hashes and reversed intervals from T10, one wei, large amounts and leap-day boundaries. `npm run build` passed with Vite 8.4.2.
- **Initial rendering check** — A temporary React static markup check confirmed the default direct ETH fields and absence of contract and second-step fields.

The project developer completed the following manual browser checks.

| Check | Observed result | Outcome |
| --- | --- | --- |
| Visual inspection | The developer approved the interface layout. | Pass |
| Claim type | Switching between direct and two-step transfers displayed the corresponding fields. | Pass |
| Required fields | The form rejected empty required fields. | Pass |
| TX1 | The form accepted the Appendix B inputs for TX1. | Pass |
| Token contract | The contract field appeared only for direct ERC-20 transfers. | Pass |
| UTC interval | The form rejected an invalid interval. | Pass |

**B03 completed.** The final review repeated all 10 automated validation tests and the production build successfully. The TX1 browser check covered input validation only. End-to-end claim verification remains open.

**Next backlog item — B04 – Direct ETH verification.**

## 2026-12-18

### B04.1 – Direct ETH verification function

- Started from a clean working tree at `5c7f13b`. Added the pure `verifyDirectEth(claim, evidence)` function and offline tests. Reused B03 validation. Invalid or unsupported claims raise a TypeError before comparison.
- Required both transaction hashes to match the claim. Checked Mainnet, block references, index, addresses, value, receipt status and UTC time for usable B02 data. Missing, malformed or inconsistent required evidence returns Insufficient evidence with five null checks, even if another field differs. A null recipient is treated conservatively as unavailable for direct transfer comparison.
- Compared top-level sender, recipient, exact wei using BigInt, successful execution and the half-open UTC window (start included, end excluded). All five matches give Supports. A mismatch on complete, consistent evidence gives Contradicts, including a failed receipt. Internal transfers are excluded.
- **Passed on Node.js 24.21.0** — Syntax check and 63 offline tests (32 B04.1, 10 B03, 21 B02). From the repository root, run `node --test --test-isolation=none` separately with `frontend/test/verifyDirectEth.test.js`, `frontend/test/validation.test.js` and `backend/test/etherscan.test.js`.
- **Fixture results** — Appendix B TX1 and recorded B02 identifiers gave Supports for T01, Contradicts for T03–T05 and Insufficient evidence for T09 simulations. Tests covered a one-wei difference, both UTC boundaries and evidence for another hash. These are function tests. No live lookup, endpoint or UI integration was performed. The function relies on B02 for block membership and timestamp provenance.
- **AI contribution** — Codex proposed the design, implemented the approved function and tests, ran the checks and drafted this entry. Developer review remains pending.
- **Next step** — Review B04.1 before separate approval for B04.2. B04 remains in progress.

### B04.1 – Review corrections and live TX1 checks

- The developer reviewed the initial verifier and approved three corrections. The following recipient rule supersedes the initial treatment of null.
- A confirmed creation requires explicit null destinations on both transaction and receipt, successful execution and a valid contract address. With otherwise complete, linked data this contradicts the claimed direct recipient. Missing, malformed or conflicting creation details yield Insufficient evidence. No internal transfers are analysed.
- Compared chain IDs, block numbers and transaction indices numerically with BigInt as in B02. Both inputs must be hexadecimal strings with 1–64 digits. Leading zeros are accepted for these identifiers. Hashes retain their fixed width and wei values retain strict quantity validation.
- Exported B03's existing utcTime helper and reused it for claim boundaries. The UTC start is inclusive and the end exclusive.
- **Automated checks passed** — Repeated the three test commands above with Node.js 24.21.0. All 77 tests passed (21 B02, 10 B03, 46 B04.1). The 14 new tests cover creation evidence, missing and malformed fields, numeric equivalence, large adjacent integers and UTC boundaries during a daylight saving transition. Syntax checks passed for both changed source modules.
- **Live TX1 passed before and after the corrections** — Called getTransactionData with the Appendix B hash and passed the result directly to verifyDirectEth with the stated parties, 0.1 ETH and the UTC window from 10 June 2026 midnight to 11 June midnight. Both runs returned Supports with all five checks true. The initial sandbox request required a retry with network access. Contract creation was simulated only. No endpoint or UI was involved.
- **AI contribution** — Codex implemented the approved corrections, added edge cases, ran regression and live checks and documented the results. B04.2 has not started.

### B04.2 – Local transaction endpoint

- The developer approved B04.1 and authorised B04.2 only. Added `GET /api/transactions/:hash` to the existing loopback server. The backend start command loads the optional local environment file. Importing the server for tests does not start a listener.
- Validate the 32-byte hexadecimal hash before calling B02's `getTransactionData`. Return only public fields used by B04.1 and disable response caching. Invalid hashes return HTTP 400. A null result returns HTTP 404 with a pending or currently unavailable message. This does not establish that the transaction never existed. Lookup errors return a fixed HTTP 502 message without provider details.
- **Passed on Node.js 24.21.0** — Syntax check and 82 tests (5 endpoint, 21 B02, 10 B03, 46 B04.1). From the repository root, run `node --test --test-isolation=none` separately with `backend/test/server.test.js`, `backend/test/etherscan.test.js`, `frontend/test/validation.test.js` and `frontend/test/verifyDirectEth.test.js`.
- Endpoint tests used real local HTTP and mocked outbound fetch. Verified health and unrelated routes, rejection before lookup, selected response fields, missing and pending results, rate limits, provider errors and inconsistent hashes. Also started the configured Node command, confirmed HTTP 200 and the original JSON body at `/health` on port 3001, then stopped the test server.
- **Limitations** — No live Etherscan lookup through this endpoint or frontend integration. Pending and unavailable data share a response because B02 returns null for both. B04.3 awaits approval.
- **AI contribution** — Codex implemented the endpoint and start configuration, wrote the HTTP tests, ran the checks and documented the results for developer review.

### B04.3 – Direct ETH form integration

- After developer approval of B04.2, configured Vite's local API proxy and connected the React form to the transaction endpoint. B03 validation runs first. Only direct ETH triggers a lookup. The existing verifier produces the outcome and five checks. ERC-20 and two-step claims remain input-only.
- Added loading feedback and disabled submission during retrieval. Form changes clear results and abort pending browser requests. An aborted request cannot display results or clear a newer request's loading state. HTTP 404 maps to unavailable evidence. Network and other HTTP failures display a generic technical message without classifying the claim.
- **Regression pass** — Repeated all four test commands listed under B04.2 on Node.js 24.21.0. All 82 tests passed (5 endpoint, 21 retrieval, 10 validation, 46 verifier). In frontend/, `npm run build` passed with Vite 8.4.2.
- **Live integration** — A malformed hash returned HTTP 400 through Vite. The first sandboxed TX1 request returned HTTP 502. With network access, the same proxy and backend route returned HTTP 200. Reused one live response in the verifier for the Appendix B cases below. Checked every individual field.

| Case | Expected | Observed | Result |
| --- | --- | --- | --- |
| T01, TX1 as recorded | Supports | Supports, five matches | Pass |
| T03, 5 ETH | Contradicts | Only amount mismatched | Pass |
| T04, sender used as recipient | Contradicts | Only recipient mismatched | Pass |
| T05, 11 June UTC | Contradicts | Only time window mismatched | Pass |

- **Limitations** — The live test used Node.js through the actual Vite proxy and backend, bypassing React events. The regression suites do not exercise browser interactions. Manual browser review of results, loading, cancellation, validation and error feedback remains open. No B05 work.
- **AI contribution** — Codex implemented the React integration, result styling and proxy configuration, ran the regression, build and live checks, and documented the results and browser test instructions.

### B04 – Manual browser review and completion

The project developer confirmed that all manual browser tests passed. The [browser instructions](README.md#verify-direct-eth-in-the-browser-b04) include the TX1 baseline. Restore it before each variation.

| Browser check | Observed result | Status |
| --- | --- | --- |
| T01 – TX1 as recorded | Supports, with all five checks matching | Pass |
| T03 – Change the amount to 5 ETH | Contradicts, only the amount mismatched | Pass |
| T04 – Use the sender as the recipient | Contradicts, only the recipient mismatched | Pass |
| T05 – Move the window to 11 June 2026 UTC | Contradicts, only the time window mismatched | Pass |
| T09 – Unavailable transaction data | Insufficient evidence, with all five checks unavailable | Pass |
| T10 – Malformed hash or reversed time window | Field errors blocked the lookup | Pass |
| Technical error during retrieval | The form displayed a retry message without a verdict | Pass |
| Transfer type restrictions | Only direct ETH triggered verification. ERC-20 and two-step claims used local validation only | Pass |
| Loading and stale results | Submission was disabled during lookup. Editing cleared previous results and cancelled pending requests. No stale result appeared | Pass |

**B04 completed on 18 December 2026.** Codex recorded the developer's browser results and reran all 82 automated tests successfully. Browser interactions remain manually tested. Verification covers top-level direct ETH transfers only.

**Next step** — B05 awaits separate approval and has not started.
