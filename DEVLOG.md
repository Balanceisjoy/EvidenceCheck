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

### B05.1 – ERC-20 Transfer log decoding

- The developer approved B05.1 only. Added the pure `decodeTransferLogs(logs, contract)` function and offline tests without new dependencies. Backend and UI remain unchanged.
- Validate the requested contract before decoding. Compare emitter and Transfer signature case-insensitively. Require three topics, zero-padded indexed addresses and one 32-byte unsigned value. Convert the value through BigInt to an exact decimal string in base units. No token precision is assumed.
- Keep each result at its input position. Decoded transfers retain the emitter, parties, amount, transaction and block hashes, block number, transaction index and log index. A different valid emitter or event signature is unrelated. Missing or malformed entries mark the collection incomplete even alongside valid transfers. Removed logs are flagged as unusable. Missing and malformed collections differ from an empty array.
- **Offline checks passed on Node.js 24.21.0** — From the repository root, run `node --check frontend/src/erc20Transfer.js` and `node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js`. All 106 tests passed (24 new and 82 existing), with no failures or skips. Tests include zero, maximum uint256, malformed evidence and mixed logs. The reconstructed Appendix B TX2 log yielded the stated parties and 100000000 base units. Its block hash and indices are synthetic.
- **Limitations** — Collection status describes decoding only. Identifier formats are checked without comparing them to a parent receipt. No live lookup, event selection, aggregation, decimal lookup or claim classification was performed. T02 remains open.
- **AI contribution** — Codex implemented the decoder and tests, ran the checks and documented the results. Developer review is pending. B05.2 has not started.

### B05.2 – Direct ERC-20 verification with supplied evidence

- The developer approved B05.1 and authorised B05.2 only. Added the pure `verifyDirectErc20(claim, evidence)` function. Extracted shared B04 evidence, UTC and exact amount helpers into `directEvidence.js`. ETH still uses 18 decimals. Both ERC-20 test suites now use the same reconstructed TX2 fixture.
- Reuse B05.1 to decode the receipt. Check every log against the linked Mainnet transaction and receipt by transaction hash, block hash, block number and transaction index. Reject removed logs and duplicate numeric log indices across the entire receipt. Missing, malformed or conflicting evidence yields Insufficient evidence with a reason.
- Select a sole candidate from the specified contract, otherwise narrow by both parties and then exact amount. Return the selected event with its identifiers and six checks. Never sum events. Missing or ambiguous candidates yield Insufficient evidence. A linked failed receipt contradicts successful execution without requiring decimals. Retained logs conflict with a failed receipt and prevent that conclusion.
- **Precision** — Require `evidence.token` with matching contract and blockHash, integer decimals (0–255), a nonblank source and verified set to true. Use BigInt for exact comparisons. Insignificant trailing zeros are accepted. Excess nonzero precision raises RangeError without rounding. Invalid claims raise TypeError.
- **Offline pass on Node.js 24.21.0** — From the repository root, run `node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js`. All 153 tests passed (47 new, 106 existing), none skipped. Appendix B TX2 with six decimals gave Supports and six matches for T02 offline. Tests include a synthetic outer sender, adjacent large integers, UTC boundaries, duplicate identifiers, conflicting receipts and multiple events.
- **Limitations** — The caller must establish the provenance and historical validity of token precision. The verifier checks the supplied metadata and cannot independently authenticate its source. A latest-only lookup does not establish historical precision. The TX2 block hash and indices remain synthetic. Live T02 and browser verification remain open.
- **AI contribution** — Codex extracted the shared helpers, implemented the verifier, shared the fixture, wrote and ran tests and documented results. Developer review is next. Backend and UI are unchanged. B05.3 has not started.

### B05.3 – ERC-20 receipt logs and decimal provenance

- The developer approved B05.2 and authorised B05.3. The existing ETH route retains its original three calls and response. For ERC-20 append `?contract=<20-byte address>` to `GET /api/transactions/:hash`. Reject invalid or repeated parameters before lookup. Forward only public log fields, keeping all positions for B05.1 and B05.2. Skip precision lookup for failed execution. The key stays in the backend.
- On success call Mainnet Etherscan V2 eth_call with the contract, selector `0x313ce567` and tag `latest`. Record source, tag and verified=false without binding current metadata to a historical block. Decode only a 32-byte ABI uint8. Empty, invalid or null values and explicit code 3 execution reverts yield null decimals. Provider failures remain technical errors.
- **Historical investigation** — [Etherscan eth_call](https://docs.etherscan.io/api-reference/endpoint/ethcall) documents latest only. Live calls with TX2 block 0x185750e, control block 0x1 and latest all returned 6. The block tag cannot establish historical state. [ERC-20 transfers](https://docs.etherscan.io/api-reference/endpoint/tokentx) returned one matching row with tokenDecimal 6 when filtered by token sender, USDC contract and startblock=endblock=25523470, then matched by hash, parties and raw amount. The documentation gives no guarantee that precision reflects execution-time state. These probes are separate from routine retrieval.
- **Live TX2 retrieval passed, T02 remains open** — With backend configuration loaded, start the backend and request the route above with the Appendix B TX2 hash and contract. Pass the JSON unchanged to verifyDirectErc20 with the Appendix B parties, 100 tokens and the UTC day of 13 July 2026. Initial sandbox network access failed. With network access the fourth call hit a rate limit (HTTP 502 from the local route). Waiting 1.1 seconds after the third response yielded HTTP 200. This delay does not coordinate concurrent requests.
- Observed successful execution at 2026-07-13T11:40:47.000Z in block 25523470, hash `0xbbaa6fef8446a82268f9817b37712dac14b19d5919cc12e7d39ea0d25878637e`, transaction index 0x22a and log index 0x317. One Transfer matched the expected contract, sender, recipient and 100000000 base units. Latest decimals were 6. Live classification was **Insufficient evidence** because historical precision was unverified. Appendix B expects Supports. No fixture override was applied.
- **Regression pass** — On Node.js 24.21.0 run `node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js` from the root. All 158 tests passed (153 previous, 5 new), none skipped. Covered contract validation, ETH compatibility, log projection, latest-only classification, failed execution, ABI boundaries, reverts and rate limits.
- **AI contribution and next step** — Codex investigated API guarantees, implemented retrieval, ran offline and live checks and documented results. Review whether independently documented, contract- and block-specific precision can be supplied as reviewed evidence under the project plan. Otherwise retain Insufficient evidence. No UI changes or B05.4 work.

### B05.3 – Optional Archive RPC extension

- **Approved technical deviation** — The original plan names Etherscan V2 for Mainnet retrieval. The developer approved an optional second provider exclusively for historical ERC-20 precision and accepted block-end evidence subject to matching parent and referenced states. Etherscan remains primary for transactions, receipts, logs and block times. The archive path replaces the previous latest lookup and delay. No SDK, new npm dependency or UI change.
- Configure the backend-only HTTPS endpoint via `ETHEREUM_ARCHIVE_RPC_URL` as described in [README](README.md#optional-historical-erc-20-precision-b05-backend). Never store the URL in evidence. Record a public source label, method, chain ID, both heights, hashes and observed values when available. Generic transport errors exclude provider messages and URLs.
- Cross-check Mainnet, block height, hash and transaction position. Read the parent hash from the matched archive header. Call decimals() at both hashes with [EIP-1898](https://eips.ethereum.org/EIPS/eip-1898) canonical selectors. Only equal, valid uint8 values establish historical block precision. Missing configuration, inconsistent references, unavailable values or disagreement leave decimals null and verified false. B05.2 then returns Insufficient evidence for a successful transfer. No latest fallback. Technical provider failures remain separate.
- **Limitations** — Matching boundary values cannot exclude temporary changes within a block or prove the exact execution-time state. The provider must honor historical selectors. This does not independently prove state or finality. A token first deployed in the referenced block may lack a parent value.
- **Offline pass on Node.js 24.21.0** — From the root run `node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js`. All 184 tests passed, zero skipped. Replaced obsolete latest-only tests with historical RPC and endpoint tests covering canonical selectors, wrong chain and block, ABI limits, missing or different values, no fallback, credential redaction and verifier outcomes. ETH regressions passed.
- **Live tests pending** — No archive URL was configured in the process or local backend environment file. After configuration repeat TX2, check that block 1 cannot return valid USDC precision and reject a deliberately mismatched reference. The earlier Etherscan-only live result does not validate this extension. T02 remains open.
- **AI contribution** — Codex implemented the archive client and endpoint integration, updated tests and setup documentation, checked configuration presence without printing credentials and ran the offline suite. Developer review and live checks remain. B05.4 has not started.

## 2026-12-19

### B05.3 – Live archive checks and T02

The sandbox attempt returned HTTP 502 locally and could not complete the block 1 control. With network access, all three checks passed. Etherscan supplied the Mainnet transaction, receipt, logs and block time. Alchemy supplied the archive cross-checks and historical precision. No latest-state fallback was used.

| Test | Expected | Observed | Result |
| --- | --- | --- | --- |
| Appendix B T02, TX2, 100 USDC on 13 July 2026 UTC | Supports | HTTP 200. One Transfer of 100000000 base units at 11:40:47 UTC. Contract, sender, recipient, amount, execution and time window all matched. Supports | Pass |
| Mainnet block 1, same USDC decimals() selector | No usable precision | Direct canonical block-hash eth_call returned empty data (`0x`), distinct from an encoded zero | Pass |
| TX2 with only the transaction's block hash replaced by 32 zero bytes in memory | Reject before decimals lookup | The archive helper returned verified=false after chain and block checks. No eth_call was issued for this control | Pass |

For T02, run the README TX2 endpoint with both providers configured and pass the response unchanged to verifyDirectErc20 with the Appendix B parties and the UTC day ending at 14 July 00:00 exclusive. The live run used the local Node server on an ephemeral loopback port. Transaction index 0x22a and log index 0x317 matched the earlier retrieval. Both canonical block-hash calls returned 6, so the backend marked block-state precision verified.

- Parent block 25523469 — `0xe92dfa86cc7536658031bc3864b590aad24038feb9b681c79125d2bcb224c295`
- TX2 block 25523470 — `0xbbaa6fef8446a82268f9817b37712dac14b19d5919cc12e7d39ea0d25878637e`
- Control block 1 — `0x88e96d4537bea4d9c05d12549907b32561d3bf31f45aae734cdc119f13406cb6`

**Approval and limits** — The developer approved the archive extension. School approval of the deviation from the original Etherscan-only retrieval plan remains pending. Equal block-end values cannot exclude temporary changes within the block. T02 passed through the backend and verifier. Browser integration remains untested and B05.4 has not started.

**AI contribution** — Codex ran the live retrieval, verifier and negative controls and recorded the results. Only DEVLOG.md was changed for this review.

### B05.4 - Direct ERC-20 form integration

- The developer approved B05.3 technically and authorised B05.4. School approval of the archive provider remains pending. Direct ERC-20 sends the hash and contract through the existing proxy. The form shows six checks, the precision source, both block heights and the block-end limitation when available. ETH retains five checks. Two-step ETH remains validation-only.
- Shared lookup code passes the abort signal and rejects late responses. Editing clears prior feedback. With verified precision, excess nonzero digits produce an amount error before event selection, even without a matching event. The form focuses that field. Provider errors remain separate.
- **Regression pass** - On Node.js 24.21.0 run `node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js` from the root. All 189 tests passed, zero skipped. Five new tests cover request fields and metadata, precision feedback, ETH, HTTP 404 versus 502 and cancellation. The production build passed with Vite 8.4.2 using `npm run build` in frontend/.
- **Live T02 pass** - Called the form's lookupDirect function from Node through Vite, the local backend, Etherscan and Alchemy using the [TX2 browser inputs](README.md#verify-direct-erc-20-in-the-browser-b05). HTTP 200, Supports, six matches. Both block boundaries returned six decimals and the response included the historical limitation. Replaying the same live response with 100.000001 gave Contradicts. With 100.0000001 the function returned an amount validation error.
- **Limitations and next steps** - The integration test bypassed React events and browser rendering. Manual checks of display, focus, cancellation, errors and transfer modes remain open. No B06 work.
- **AI contribution** - Codex integrated the form, added lookup regression tests, ran the automated suite, build and live integration, and documented results and manual checks.

### B05 – Technical completion and manual browser review

On 19 December 2026 the developer confirmed all 12 manual tests and both archive configuration checks. Use the [TX2 baseline](README.md#verify-direct-erc-20-in-the-browser-b05) and restore the original inputs between variations.

| Test | Browser action | Observed result | Status |
| --- | --- | --- | --- |
| M01 / T02 | Verify TX2 with 100 USDC | Supports, six matches. Alchemy, both six-decimal block states and the limitation were displayed | Pass |
| M02 | Enter 101 USDC | Contradicts, amount mismatch only | Pass |
| M03 | Enter 100.000001 USDC | Contradicts, one base unit above the transfer | Pass |
| M04 | Enter 100.0000001 USDC | Precision error at the amount field, no verdict or technical error | Pass |
| M05 | Copy the sender into the recipient field | Contradicts, recipient mismatch | Pass |
| M06 | Move the window to 14–15 July 2026 UTC | Contradicts, time window mismatch | Pass |
| M07 | Shorten the token contract address | Local validation blocked lookup | Pass |
| M08 | Edit a field after verification | Previous result cleared | Pass |
| M09 | Edit during retrieval | No stale result appeared | Pass |
| M10 | Stop the backend and submit | Technical error without a verdict | Pass |
| M11 | Repeat TX1 for direct ETH | Supports, five matches | Pass |
| M12 | Select two-step ETH | Only Validate inputs was available | Pass |
| Archive RPC unavailable | Restart without archive configuration and verify TX2 | Insufficient evidence, historical precision unavailable | Pass |
| Configuration restored | Restore the normal backend configuration and repeat TX2 | Supports again | Pass |

**Final regression pass** — On Node.js 24.21.0, `node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js` passed all 189 tests with zero failures or skips. From the repository root, `npm --prefix frontend run build` passed with Vite 8.4.2.

**B05 is technically complete.** School approval of Alchemy as an additional archive provider remains pending. Record the school's decision when received. Matching block-end precision cannot exclude temporary changes within the block. B06 has not started.

**AI contribution** — Codex documented the developer's manual results, reran automated tests and the build, and reviewed the B05 changes for staging.

### B06.1 – Transaction order and evidence consistency

- The developer approved B06.1 only for implementation. Added the pure `compareTransactionOrder(first, second)` function for two B02 evidence objects. Check transaction hash format, reuse `usableEvidence` for each linked Mainnet transaction and receipt, and use `sameHex` for case-insensitive identifiers. Duplicate transaction hashes yield null.
- Compare block heights using BigInt. Different heights require distinct block hashes and strictly increasing UTC timestamps in height order. Equal heights require matching block hashes and timestamps. Only then compare transaction indices using BigInt. Identical positions, missing data and inconsistencies yield null in either direction. Return true for forward order and false only for confirmed reverse order.
- **Offline pass on Node.js 24.21.0** — From the repository root, `node --check frontend/src/transactionOrder.js` passed. `node --test --test-isolation=none frontend/test/transactionOrder.test.js` passed 30 new tests. `node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js` passed all 219 tests (189 existing and 30 new), zero failures or skips. Synthetic cases include both directions, conflicting references, invalid timestamps, leading zeros and adjacent integers above the safe Number range.
- **Limits** — B02 supplies block membership and timestamp provenance. The helper checks internal consistency independently of the submitted claim. A failed transaction can still have a known position. Order alone establishes neither successful transfers nor continuity of funds. No live lookup or sequence classification was performed.
- **AI contribution** — Codex implemented the helper and offline tests, ran the checks and documented the decisions. Developer review is next. B06.2 has not started.

### B06.2 – Two-step ETH verification

- The developer reviewed and approved B06.1 and authorised B06.2 only. The pure verifyTwoStepEth function validates the two-step ETH claim, then calls verifyDirectEth for A to B and B to C with separate hashes and amounts and one UTC window. Each direct check binds the transaction and receipt to the corresponding claimed hash before either sequence check runs.
- Compare the observed first recipient and second sender separately from their individual matches to B. Reuse compareTransactionOrder without sorting. If both records are usable but their block references or times conflict, the sequence is Insufficient evidence and both sequence checks are unavailable. Individual leg results describe each record in isolation.
- A confirmed mismatch in one leg can contradict the claim when the other record is entirely absent (null or undefined). A supplied but unusable record is handled conservatively as Insufficient evidence. Invalid claims raise TypeError. Fund continuity always has a separate Insufficient evidence assessment because order cannot establish the origin of funds.

| Appendix B offline case | Expected | Observed | Result |
| --- | --- | --- | --- |
| T06 – TX1 then TX3 | Supports | Both direct checks passed for 0.1 and 260 ETH. The observed B and order matched | Pass |
| T07 – TX3 then TX1 with reversed amounts | Contradicts | Reverse order and broken address link. Using TX3's recipient as B also exposed the second sender mismatch | Pass |
| T08 – Same funds claimed for T06 | Insufficient evidence for continuity | Sequence Supports, continuity Insufficient evidence | Pass |

- **Offline pass on Node.js 24.21.0** — From the root, run `node --check frontend/src/verifyTwoStepEth.js` and `node --test --test-isolation=none frontend/test/verifyTwoStepEth.test.js`. All 31 new tests passed. `node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js` passed all 250 tests (219 existing and 31 new), zero failures or skips. Tests include isolated reverse order within one block, one-wei differences, UTC boundaries, failed receipts, wrong references and conflicting positions.
- **Limitations and AI contribution** — The Appendix B fixtures use synthetic block hashes and indices. Codex implemented the verifier, wrote and ran offline tests and documented results. No live retrieval, backend or UI changes. Developer review is next. B06.3 has not started.

### B06.3 – Sequential evidence retrieval and live integration

- The developer approved B06.2 and authorised B06.3 only. Extracted fetchEvidence for direct and two-step lookups. lookupTwoStep validates before retrieval, requests each hash in claim order through the existing GET /api/transactions/:hash route and passes both responses to verifyTwoStepEth. HTTP 404 yields null for that leg while the other can still be assessed. Network errors and other unsuccessful HTTP responses interrupt retrieval without a verdict. The same abort signal covers both requests, the pause and late responses.
- **Rate limit observed** — Without a pause, TX1 returned HTTP 200 after three Etherscan calls. The fourth call (TX3 transaction lookup) returned an explicit rate-limit message with provider HTTP 200, translated to local HTTP 502. Added an abortable 1.1-second pause after the first response body. Both sequences then completed with HTTP 200 for all four local lookups. This spacing does not coordinate concurrent clients or guarantee future quota availability. No automatic retries.
- **Live procedure** — From Node, use the backend environment and start the existing server on an ephemeral loopback port. Resolve the frontend's relative requests against that port. Call lookupTwoStep with Appendix B TX1 (0.1 ETH) then TX3 (260 ETH), using the UTC interval from 10 June 2026 midnight through 2 July midnight exclusive. Inspect the separate continuity result. Wait 1.6 seconds between test runs. Repeat with the references and amounts reversed, using TX3's sender and recipient as A and B and TX1's recipient as C. Both runs fetched fresh Mainnet evidence. TX1 was at block 25286315, index 0x61, 10 June 10:01:23 UTC. TX3 was at block 25435264, index 0xc4, 1 July 04:25:59 UTC.

| Live case | Expected | Observed | Result |
| --- | --- | --- | --- |
| T06 – TX1 then TX3 | Supports | Supports, ten individual checks plus address link and order matched | Pass |
| T07 – TX3 then TX1 | Contradicts | Contradicts, reverse order, broken address link and second sender mismatch | Pass |
| T08 – Continuity assessed from T06 | Insufficient evidence for continuity | Insufficient evidence for continuity while the sequence remained Supports | Pass |

- **Regression pass** — On Node.js 24.21.0, run `node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js` from the root. All 259 tests passed (250 existing and 9 new), zero failures or skips. New cases cover sequential retrieval, validation, HTTP 404 and 502 on either leg, cancellation and late responses.
- **AI contribution and limits** — Codex extracted the shared HTTP logic, implemented sequential lookup, diagnosed the live rate limit, added tests and recorded the results. The live checks exercised the frontend lookup function and local backend without React or Vite. Browser behaviour remains untested. No backend or UI changes. Developer review is next. B06.4 has not started.

### B06.4 – React integration and test preparation

- The developer approved B06.3 and authorised B06.4. The existing form now calls lookupTwoStep after local validation. All modes share loading, cancellation, stale-response protection and technical error handling. The shared checks list renders five fields per leg plus the observed address link and order. The form explains the continuity limitation before submission and every sequence result shows a separate fund continuity assessment.
- **Automated pass** — On Node.js 24.21.0 run `node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js` from the root. All 260 tests passed (259 existing plus a React rendering test covering all three sequence outcomes), none skipped. `npm --prefix frontend run build` passed with Vite 8.4.2.
- **Live integration** — Used the [README browser inputs](README.md#verify-a-two-step-eth-sequence-b06) with the frontend lookup functions from Node, Vite's actual proxy and the local backend. Rendered Result using React server rendering. All six initial requests returned HTTP 200. T06 gave Supports with 12 matches. T07 gave Contradicts with nine matches and mismatches for the second sender, address link and order. Direct ETH TX1 and ERC-20 TX2 gave Supports with five and six matches respectively.
- **T08** — An initial literal heading check missed the rendered text. A second live TX1 and TX3 lookup confirmed the full heading “Fund continuity · Insufficient evidence” and the explanation alongside a supported sequence. The rendering test also checks that the limitation remains for contradictory and unavailable sequences.
- **AI contribution and limits** — Codex integrated the form, added the rendering test, ran regressions, production build and live checks, and prepared manual instructions. Static rendering does not exercise browser interactions, focus, layout or cancellation in React. All B06 manual browser tests await developer execution. School approval of Alchemy remains pending. B07 has not started.

### B06 – Technical completion and manual browser results

The developer confirmed all 16 browser tests on 19 December 2026 using the [B06 test inputs](README.md#verify-a-two-step-eth-sequence-b06).

| Test | Browser action | Observed result | Status |
| --- | --- | --- | --- |
| M01 / T06 | TX1 then TX3 | Supports, all 12 checks matched | Pass |
| M02 / T07 | Reverse the references and leg details | Contradicts, second sender, address link and order mismatched | Pass |
| M03 / T08 | Assess continuity for T06 | Insufficient evidence for continuity, sequence still supported | Pass |
| M04 | First amount 0.100000000000000001 ETH | Contradicts, first amount mismatch | Pass |
| M05 | Second amount 261 ETH | Contradicts, second amount mismatch | Pass |
| M06 | Enter A as B | Contradicts, first recipient and second sender differ from the claimed B | Pass |
| M07 | End at 2026-07-01 04:25:59 UTC | Contradicts, exclusive end excludes TX3 | Pass |
| M08 | Enter TX1 twice | Local validation rejected duplicate hashes | Pass |
| M09 | Reverse the dates | Local validation rejected the interval | Pass |
| M10 | Use an unknown second hash | Insufficient evidence for the sequence | Pass |
| M11 | Edit after verification | Previous result cleared | Pass |
| M12 | Edit during retrieval | No stale result appeared | Pass |
| M13 | Switch to direct mode during retrieval | Pending sequence lookup cancelled | Pass |
| M14 | Submit with the backend stopped | Technical error without a verdict | Pass |
| M15 | Direct ETH with TX1 | Supports, five matches | Pass |
| M16 | Direct ERC-20 with TX2 | Supports, six matches | Pass |

**UI clarification** — After the manual review, Codex changed the sequence result label to **First recipient = second sender** and updated the rendering assertion. The form label **Intermediate address (B)** and the verification logic are unchanged. M06 illustrates why the observed link can match even when both transfers conflict with the claimed B.

**Final regression and AI contribution** — Codex documented the developer's results and reran `node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js` and `npm --prefix frontend run build` from the root. All 260 tests passed with no skips. Vite 8.4.2 built the production frontend successfully. The revised wording was checked by automated rendering after the manual tests.

**B06 is technically complete.** Transaction order cannot establish continuity of funds. School approval of Alchemy as the additional archive provider remains pending. B07 has not started.

## 2026-12-20

### B07.1 – Classification rules and regression baseline

- The developer approved B07 planning and authorised B07.1 only. Added offline tests in `frontend/test/classification.test.js`. No production, backend, UI or dependency changes.
- Across direct ETH, direct ERC-20 and two-step ETH, matching evidence supports the claim. Reliable sender and amount mismatches or a linked failed execution contradict it. Missing records, missing receipts or timestamps, unlinked failed receipts and inconsistent block references cannot establish an apparent amount mismatch. Invalid claims, excess token precision and HTTP 502 remain outside the three verdicts.
- Preserved confirmed versus incomplete contract creation, ambiguous or absent token events, unverified precision and B06's distinction between an absent leg and a conflicting record alongside a confirmed failure. Fund continuity remains Insufficient evidence for all three sequence outcomes.
- **Review finding 1** — With synthetic failed receipts retaining logs, direct and two-step ETH return Contradicts while ERC-20 returns Insufficient evidence. The backend forwards logs only for token requests. ETH verification cannot currently establish whether a failed receipt retained logs from the regular endpoint.
- **Review finding 2** — With synthetic verified=true metadata, decimals=6, parentDecimals=8 and blockDecimals=6, the ERC-20 verifier accepts the supplied precision. It returned Supports for the matching amount and Contradicts for a different amount. The archive backend rejects unequal or missing boundary values before setting verified=true. This test bypassed that safeguard.
- Both review tests describe current behaviour, not recommended rules. No live provider inconsistency was observed or tested. Review before changing production logic. Future result presentation should use verified facts and existing decisions without duplicating classification or inferring unsupported causes.
- **Regression pass on Node.js 24.21.0** — From the root, `node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js` passed 260 tests before the addition. `node --test --test-isolation=none frontend/test/classification.test.js` passed 34 new tests. Repeating the full command passed all 294 with no failures or skips.
- **AI contribution** — Codex compared the existing decision paths, wrote and ran the baseline tests, checked the backend boundaries and documented the findings for developer review. School approval of Alchemy remains pending. B07.2 has not started.

### B07.1 – Approved consistency corrections

- The developer approved both findings. These corrections supersede the two characterization tests above. Shared usableEvidence now rejects nonempty or malformed log collections on failed receipts for all three verification types. Omitted, null or empty logs allow an otherwise reliable failure to contradict successful execution. ETH requires no additional retrieval. The ERC-20 verifier now uses the shared inconsistent-evidence path for conflicting logs.
- For successful ERC-20 transfers, knownDecimals requires parentDecimals and blockDecimals to strictly equal the declared integer decimals already validated in the range 0–255. Missing, malformed or conflicting boundary values yield Insufficient evidence even when verified is true. This checks supplied metadata without independently authenticating the archive source. A reliable failed execution still requires no token precision.
- **Regression pass** — On Node.js 24.21.0 run `node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js` from the root. All 308 tests passed with no failures or skips. Coverage includes retained and malformed logs, omitted logs, invalid boundary metadata and a precision conflict with both matching and mismatching claimed amounts.
- **AI contribution** — Codex moved the receipt rule into shared validation, tightened precision checks, updated synthetic fixtures and regression expectations, ran the suite and documented results. No backend, UI or dependency changes. B07.2 has not started.

### B07.2 – Shared result structure and reasoning

- The developer approved B07.1 and authorised B07.2 only. Added the standalone buildVerificationResult helper in frontend/src/verificationResult.js. It takes one verifier decision, optional selected field comparisons and a separate list of limitations. It preserves the supplied outcome and true/false/null checks. It does not retrieve evidence, repeat comparisons or change classifications.
- Checks, observations and mismatch reasons follow alphabetical field order. Every verified mismatch in a Contradicts result gets a field, stable code and English explanation. When no local check identifies the conflict, retain a supplied explanation or use a general message. Insufficient evidence uses a generic code and the verifier's explanation when available. No cause is inferred from missing fields or parsed from text.
- Only selected scalar claimed and observed values are accepted. Missing values and unavailable observations become null. Exact base-unit amounts use decimal strings, including zero. BigInt inputs convert directly to strings. Numeric amounts are rejected to prevent precision loss. Limitations remain separate and keep caller order.
- **Tests passed on Node.js 24.21.0** — From the root, `node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js` passed 308 tests before the addition and 320 afterwards, none failed or skipped. `node --check frontend/src/verificationResult.js` and all 12 isolated tests in `node --test --test-isolation=none frontend/test/verificationResult.test.js` passed. Tests include stable ordering, multiple mismatches, unavailable observations, exact amounts and JSON round trips.
- **Limits and AI contribution** — Codex implemented and tested the isolated helper and documented the decisions. Callers remain responsible for supplying only supported public comparisons, explanations and limitations. No integration with verifiers, nested sequence results, backend or UI. No report export or hashing. Developer review is next. B07.3 has not started.

### B07.3 – Direct ETH and ERC-20 result integration

- The developer approved B07.2 and authorised direct results only. lookupDirect now passes each existing verifier decision to directResult and the shared result builder. The underlying decisions, original check order for React, optional reason, selected event and amount validation path are preserved. No changes to two-step verification.
- Record the submitted hash, asset, original amount text and inclusive/exclusive UTC boundaries separately from linked transaction references. Include selected Etherscan fields only for linked evidence. Reuse usableEvidence for token cases where the event checks are unavailable but transaction references may still be reliable. Missing or inconsistent references cannot populate observed values.
- Compared amounts are represented in wei or token base units as exact decimal strings. The original token amount remains available as input text when precision is unknown. Its base-unit value stays null. Token parties and amounts come exclusively from the verifier-selected Transfer event, which retains its log and transaction identifiers. Reuse knownDecimals and select public archive metadata, source labels and supported explanations. Unknown sources receive a neutral label. Raw responses and endpoint URLs are excluded.
- Preserve scope and provenance limitations, including internal ETH exclusions, attempted value on failed execution, single-event selection, block-end precision uncertainty, finality and address ownership. Historical precision still relies on the archive provider. School approval of Alchemy remains pending.
- **Offline pass on Node.js 24.21.0** — From the root, `node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js` passed 320 tests before integration and 330 after it, with zero failures or skips. T01 and T02 returned Supports. T03, T04 and T05 returned Contradicts for amount, recipient and UTC window respectively. T09 returned Insufficient evidence with no observed values. Other new cases cover failed ETH and ERC-20 execution, multiple mismatches, unavailable precision, ambiguous events, exact values and field selection. `npm --prefix frontend run build` passed.
- **AI contribution and limits** — Codex integrated the direct result builder, added ten mocked HTTP tests, ran regressions and the build and documented the results. No new live or manual browser tests. Backend and React UI unchanged. No export or hashing. Developer review is next. B07.4 has not started.

### B07.4 – Two-step result integration

- The developer approved B07.3 and authorised B07.4 only. Extracted the two direct claim mappings into transferClaims for reuse by the verifier and result builder. lookupTwoStep calls the existing sequence verifier once. twoStepResult uses directResult for each leg and the shared builder for sequence checks. Reasons carry first, second or sequence scope. The original classification, checks, optional reason and separate fund continuity assessment remain available to React.
- submittedClaim selects the complete submitted fields for direct ETH, direct ERC-20 and two-step ETH, including original address case, token contract when applicable, hash references, amount text and UTC inputs. The claim retains the submitted date strings. Direct time comparisons still use normalized UTC boundaries. Unrelated properties are excluded.
- The observed link records the first recipient and second sender. Order observations retain both block numbers and indices as exact hexadecimal strings. Missing or inconsistent comparisons stay null. Leg results describe their own records in isolation and cannot establish a link or order when the pair is unusable. Order never establishes fund continuity.
- **Offline pass on Node.js 24.21.0** — From the root, `node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js` passed 330 tests before changes. A temporary file lock interrupted the first post-change run. The complete rerun passed all 339 tests, zero failures or skips. `npm --prefix frontend run build` passed with Vite 8.4.2.
- T06 supported the sequence. T07 contradicted the second sender, address link and order. T08 retained Insufficient evidence for continuity. Tests also cover a wrong claimed B with a matching observed link, same-block ordering, missing or conflicting records, exact amounts, complete claims, deterministic serialization and JSON round trips.
- **AI contribution and limits** — Codex integrated the builders, extended regression assertions, added nine offline cases, ran the tests and build and documented results. No new live or manual tests. Backend and React UI unchanged. No report export or hashing. School approval of Alchemy remains pending. B07.5 has not started.

### B07.5 – Frontend integration and review

- The developer approved B07.4 and requested the claimed condition “First recipient equals second sender”. Only the comparison text changed. The submitted B remains in the claim and both individual checks. Regression coverage confirms that an incorrect B can contradict both legs while the observed link matches.
- Moved the result view into Result.jsx. Show reasons under each decision, claimed and observed values, exact expandable base units, public transaction references and historical precision information. Amounts use decimal string placement. Full identifiers wrap and have copy controls with manual selection available. The separate fund continuity section and evidence limitations remain visible. Form validation, loading, cancellation, verifier decisions and backend were unchanged.
- **Automated pass** — From the repository root on Node.js 24.21.0, `node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js` passed 339 tests before the change and 344 after it, zero failures or skips. New React rendering coverage includes one wei, missing evidence, token precision, identifiers and wrong B. `npm --prefix frontend run build` passed with Vite 8.4.2.
- **Live integration** — Used Appendix B inputs through the frontend lookup functions, Vite proxy and temporary local backend, then rendered React results to static markup. All six local requests returned HTTP 200. T01 and T02 gave Supports with five and six matches respectively. T06 gave Supports with twelve matches. T07 gave Contradicts with nine matches, broken link and reverse order. T08 remained Insufficient evidence for continuity. Reusing the live TX1 response gave Contradicts for amount (T03), recipient (T04) and UTC window (T05). Simulated HTTP 404 gave Insufficient evidence for T09. T10 remains covered by automated validation tests.
- **AI contribution and limits** — Codex implemented the presentation and wording change, ran tests, build and integration checks and prepared [manual browser instructions](README.md#review-the-verification-results-b07). Static markup does not test clipboard permissions, layout or browser interactions. All B07 manual checks await developer confirmation. School approval of Alchemy remains pending. No export, hashing or B08 work.

### B07 – Manual results and final presentation review

The developer confirmed all [14 browser tests](README.md#b07-manual-results) passed before the final presentation changes.

| Browser checks | Confirmed results |
| --- | --- |
| 1–2 · T01 and T02 | Both returned Supports. TX1 showed five matches, exact wei and the block position. TX2 showed six matches, 100000000 base units, log index 791, both archive block references, six decimals at each boundary, the source and the block-state limitation. |
| 3 · T03 | Both 5 ETH and the additional one-wei precision test returned Contradicts. The latter compared 100000000000000001 claimed wei with 100000000000000000 observed wei without rounding. |
| 4–5 · T04 and T05 | The incorrect recipient and excluded UTC time each returned Contradicts. Adding a wrong amount preserved both mismatch reasons. The UTC boundaries were labelled correctly. |
| 6–8 · T06–T08 | TX1 followed by TX3 returned Supports with twelve matches. Reversing the inputs returned Contradicts with second sender, link and order mismatches. Fund continuity remained separately classified as Insufficient evidence for the supported sequence. |
| 9 · Incorrect B | The first recipient and second sender contradicted the submitted B. Their observed equality still matched. |
| 10–11 · T09 and T10 | A missing transaction gave Insufficient evidence with no verified block reference. Invalid hash, reversed dates and excess token precision produced field errors. |
| 12 · Archive RPC | Without archive configuration TX2 gave Insufficient evidence. The claimed 100 tokens remained visible without inferred base units. Restoring Archive RPC and repeating T02 returned Supports. |
| 13 · Interaction | Edits and mode changes cleared stale state, cancelled lookups and restored the button. Backend unavailability produced a technical error without a verdict. |
| 14 · Readability | Full addresses and hashes were readable on desktop and mobile. Copying preserved every character without submitting the form. |

- **Presentation decisions** — All result types now state once that only submitted references are assessed and no other transactions are searched. Address comparisons use the full row. Copy controls can wrap below long values without changing the identifier or clipboard logic. No verification rules changed during this review.
- **Final regression** — On Node.js 24.21.0, `node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js` passed all 345 tests with zero failures or skips. `npm --prefix frontend run build` passed with Vite 8.4.2. Rendering tests check the shared message once per result and complete address text. They do not measure browser layout or exercise the clipboard.
- **Final manual confirmation** — The developer manually reviewed and approved both the address wrapping and the new evidence limitation explaining that only submitted transaction references are assessed and no other transactions are searched.
- **AI contribution and status** — Codex made the two presentation changes, extended rendering tests, ran the regression suite and build and documented the developer's results. B07 is complete. School approval of Alchemy remains pending. B08 has not started.

### B08.1 - Versioned report structure

- **Scope and decisions** - The developer approved the B08 plan and authorised B08.1 only. Added buildReport(verification, verifiedAt) in frontend/src/report.js. The caller supplies the UTC timestamp. Schema version 1 records the target Ethereum Mainnet network (chain ID 1) and a detached copy of the completed B07 result. It reuses submittedClaim and explicitly selects public fields, preserving decimal strings, null observations, scoped reasons, both legs and the separate fund continuity assessment.
- **Source attribution** - sources lists distinct public labels from linked transaction references and verified precision with a named source. Missing references contribute no source. Failed precision details remain in result.precision without implying that the archive established decimals. The network identifies the intended chain even if no transaction was available.
- **Offline verification** - Node.js 24.21.0. Before implementation, all 345 existing tests passed. After implementation, node --test frontend/test/report.test.js passed 12/12. The full command node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js passed 357/357 with zero failures, cancellations or skips. Tests use synthetic evidence and the Appendix B TX2 log fixture. All three claim types and all three outcomes retained the expected B07 data. Checks also covered JSON round trips, exact amounts, missing evidence, unverified precision, deterministic timestamps, nested extra field exclusion and input independence.
- **AI contribution and limits** - Codex implemented the builder and tests, ran the offline suites and documented the results. The builder expects completed B07 data with public text and exact amount strings. It does not validate arbitrary report input or independently verify sources or timestamps. No live or browser checks were needed for this isolated module. No dependency, UI, backend, canonicalisation, hashing, export or import changes.
- **Next step** - Developer review of B08.1 and source attribution. B08.2 has not started.

### B08.2 - Report validation

- **Scope and decisions** - The developer approved B08.1 and authorised B08.2 only. Added validateReport(report) in frontend/src/reportValidation.js. It returns a boolean for an already parsed JSON value. Version 1 uses closed object shapes, including nested observations, scoped reasons, references, events, historical precision and fund continuity. Claim fields must be strings and pass the existing validateClaim rules. Exact amounts stay strings. Missing observations, unavailable precision and absent references retain their permitted null values.
- **UTC handling** - The B08.1 builder used Date.parse, which can accept invalid dates by rolling them forward. The builder and validator now share isReportTime in validation.js. It checks ISO UTC text ending in Z and reuses utcTime for the calendar and clock checks without rewriting input. Existing form validation is unchanged.
- **Offline verification** - On Node.js 24.21.0 the baseline passed 357/357. Extended frontend/test/report.test.js to validate the existing nine claim type/outcome combinations and added seven tests with valid and malformed variants. node --test frontend/test/report.test.js passed 19/19. node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js passed 364/364 with no failures, cancellations or skips. Coverage includes leap days and invalid dates, unknown nested fields, monetary strings, failed execution, missing evidence, precision variants, sequence limits and non-mutation. Fixtures are synthetic with the Appendix B TX2 log.
- **Limits and AI contribution** - Codex implemented the validator and shared UTC check, wrote and ran tests and documented results. Acceptance establishes structural validity only. A changed but well-formed observed amount can still pass. No blockchain lookup, outcome recalculation or factual authentication occurs. Duplicate JSON keys must be detected before ordinary parsing during future import. No file handling, dependencies, UI, backend, canonicalisation or hashing changes.
- **Next step** - Developer review of B08.2. B08.3 has not started.

### B08.2 review correction and B08.3 - RFC 8785 canonicalisation

- **Approval and correction** - The developer approved B08.2 with a precision consistency check. Verified metadata now requires parentDecimals === blockDecimals && blockDecimals === decimals. A regression test changes each boundary separately and both together against the declared precision. All 20 report tests passed after this correction.
- **Dependency evaluation** - Pinned canonicalize 5.1.0 in frontend/package.json and package-lock.json (npm.cmd --prefix frontend install --save-exact canonicalize@5.1.0 --ignore-scripts --no-audit --no-fund). The Apache-2.0 ESM package has no runtime dependencies, declares Node >=22 and uses String.prototype.isWellFormed for Unicode checks. Its serializer handles recursive UTF-16 key ordering, ECMAScript primitives and lone surrogate rejection. It can omit unsupported object members, substitute null in arrays and invoke toJSON. The frontend therefore checks plain JSON data before serialization, including array density, cycles, finite numbers and data properties. No custom sorting or serialization was added.
- **Implementation** - frontend/src/reportCanonicalization.js exposes canonicalJson for JSON values and canonicalizeReport for versioned reports. The latter also requires B08.2 validation. Both return canonical text. Array order, Unicode spelling and monetary strings are preserved. Future import MUST reject duplicate object names before ordinary JSON.parse discards earlier entries. An already parsed object cannot establish whether the source contained duplicates.
- **References** - [RFC 8785 sections 3.1-3.2 and Appendix B](https://www.rfc-editor.org/rfc/rfc8785.html), [upstream library](https://github.com/erdtman/canonicalize), [pinned package](https://www.npmjs.com/package/canonicalize/v/5.1.0).
- **Tests** - Node.js 24.21.0. Baseline 364/364. After the correction and B08.3, node --test frontend/test/report.test.js frontend/test/reportCanonicalization.test.js passed 27/27. The full command node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js passed 372/372 with zero failures, cancellations or skips. Tests cover the RFC primitive example, UTF-16 sorting vector, selected Appendix B numbers, invalid Unicode in keys and values, unsupported JavaScript values, all nine report combinations, property reordering, exact amounts, array order and non-mutation. npm.cmd --prefix frontend run build passed.
- **Browser check and limits** - The UI does not yet import this module. Separately bundled src/reportCanonicalization.js using Vite library mode (IIFE, name JCS, write false) and ran the bundle in an isolated local page in headless Chrome 158. The check passed for sorted keys, unchanged "0.100", [2,1] order and rejection of a lone high surrogate. Other browsers were not exercised. These checks cover selected RFC vectors, not exhaustive conformance certification.
- **AI contribution and next step** - Codex reviewed the dependency and standard, installed the pinned version, implemented the precision correction and canonicalisation boundary, wrote tests, ran regressions and browser checks, and documented the results. Await developer review. No hashing, file handling, UI or backend implementation. B08.4 has not started.

### B08.4 - UTF-8 and Keccak-256 report hashing

- **Approval and decision** - The developer approved B08.3 and authorised B08.4 only. Installed ethers 6.18.0 with npm.cmd --prefix frontend install --save-exact ethers@6.18.0 --ignore-scripts --no-audit --no-fund. Both frontend manifests pin the version. npm.cmd ls ethers --depth=0 confirmed it.
- **Scope** - hashReport(report) in frontend/src/reportHash.js first calls canonicalizeReport, which rejects invalid reports. Ethers toUtf8Bytes encodes the complete canonical versioned object, including metadata and all nested results. Ethers keccak256 returns a separate 32-byte digest (0x and 64 hexadecimal digits). No digest is inserted into the report. Matching content against a trusted digest does not establish factual accuracy.
- **References** - [RFC 8785](https://www.rfc-editor.org/rfc/rfc8785.html), [Ethers UTF-8](https://docs.ethers.org/v6/api/utils/), [Ethers Keccak-256](https://docs.ethers.org/v6/api/crypto/), [independent js-sha3 Keccak-256 examples](https://github.com/emn178/js-sha3#example-code). Expected values for empty input, ASCII and Chinese text were taken from the independent examples. No second hashing dependency was installed.
- **Verification** - Node.js 24.21.0. Baseline 372/372. node --test frontend/test/report.test.js passed 25/25. node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js passed 376/376 with zero failures, cancellations or skips. All nine claim/outcome combinations produced correctly formatted digests. Tests covered reference vectors, full canonical bytes using TextEncoder as a separate encoding check, repeated calls, reordered keys, input preservation, invalid reports and embedded digests. Changing timestamp, amount text, outcome, reason, either leg, reference or fund continuity explanation individually changed the digest.
- **Build and limits** - npm.cmd --prefix frontend run build passed (Vite 8.4.2). The UI does not yet load the module, so a separate Vite client library build of src/reportHash.js with formats ['es'] and write false also passed. No browser runtime test or registration was performed.
- **AI contribution and next step** - Codex selected and pinned Ethers, implemented the hash function, added tests, ran the suites and builds and documented the results. Await developer review. No export, import, UI, backend or contract work. B08.5 has not started.

### B08.5 - Local JSON export

- **Approval and design** - The developer approved B08.4 and authorised B08.5 only. After lookup completes and cancellation and amount errors are excluded, App prepares a single snapshot. prepareExport in frontend/src/reportExport.js records UTC once, calls buildReport and hashReport, and creates a readable UTF-8 application/json File containing only the complete versioned report. The digest stays separate. Repeated clicks reuse the same file via short-lived local object URLs. No report upload or persistent app storage was added.
- **UI and safety** - Result reuses the identifier and clipboard control for Copy digest, shows the timestamp and factual accuracy limitation, and offers Export JSON report. Both controls use type button. Edits, mode changes and resubmission clear the completed snapshot and abort pending work. Failed preparation leaves the verification visible without export controls. No backend changes.
- **Automated checks** - Node.js 24.21.0. Baseline 376/376. node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js passed 379/379 with zero failures, cancellations or skips. Three new tests and expanded rendering assertions covered all nine type/outcome combinations, complete file contents, digest recomputation, separation, repeated reads after clock and input changes, synthetic credential exclusion, cancellation, invalid input and controls. npm.cmd --prefix frontend run build passed with Vite 8.4.2.
- **Browser check and limits** - An isolated headless Chrome run used the production JS with synthetic direct ETH input, mocked 404, delayed and 502 responses and a clipboard stub. The page reported PASS for digest copying, stale result removal, cancellation and lookup failure. Chrome wrote two Insufficient evidence downloads. The process timed out during shutdown after reporting PASS. A separate Node check confirmed both 1699-byte files were byte-identical and both recomputed digests matched the copied value. The first test harness attempt failed before launch due to Vite output shape. Real clipboard permission prompts, live providers and visual layout were not tested.
- **AI contribution and next step** - Codex implemented local export and controls, added tests, ran regressions, build and browser checks, independently compared the downloads and documented results. Await developer review. No import, registration or B08.6 work.

### B08.6 - Local JSON import and digest comparison

- **Approval and scope** - The developer approved B08.5 and authorised B08.6 only. Added frontend/src/reportImport.js and ReportImport.jsx, mounted outside the verification form with matching App.css styling. The local view displays the reported outcome and time, full original JSON as expandable text, calculated Keccak-256 digest and optional comparison. It identifies the file as imported and unverified. A match against a supplied digest does not establish factual accuracy, authorship or trust in the supplied reference.
- **Parser and limits** - Pinned [Microsoft jsonc-parser 3.3.1](https://github.com/microsoft/node-jsonc-parser) in both frontend manifests (npm.cmd --prefix frontend install --save-exact jsonc-parser@3.3.1 --ignore-scripts --no-audit --no-fund). Reject files over 1 MiB before reading and more than 32 nested containers while visiting. These bounds leave headroom for the current three report types. Fatal UTF-8 decoding preserves a leading BOM for rejection by strict parsing. The visitor rejects syntax errors, comments, trailing commas and duplicate decoded keys within each object, including escaped equivalents, before JSON.parse. Version 1 accepts plain integer tokens as emitted by the exporter, rejecting alternate numeric spellings such as 1.0 or 1e0 to avoid silent numeric rounding. Monetary strings remain untouched.
- **Integrity and state** - Reuse validateReport and hashReport on the parsed object without rebuilding it or changing its timestamp. No upload, evidence request or storage. Compare 32-byte prefixed hex strings case-insensitively without trimming. An empty field means no comparison. Status follows the current input. Each file change clears the previous report and reference digest. A request counter ignores late successes and failures.
- **Tests** - Node.js 24.21.0 baseline 379/379. node --test frontend/test/report.test.js passed 32/32. node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js passed 383/383 with zero failures, cancellations or skips. Covered all nine exported type/outcome combinations, reformatted and changed reports, comparison states, no fetch calls, duplicate keys, malformed JSON, invalid UTF-8 and Unicode, unsupported versions, structure, size and depth limits. npm.cmd --prefix frontend run build passed with Vite 8.4.2.
- **Browser check and limits** - Isolated headless Chrome 158 ran the production JavaScript using synthetic file selections, a delayed read and a fetch stub. The first fixed-delay test checked the final field too early. Rerunning with waits for read completion passed original text display, matching, mismatch, invalid and cleared comparison, stale read suppression after a duplicate-key error, fresh file reset and zero fetch calls. Native file picker interaction and visual layout were not manually reviewed.
- **AI contribution and next step** - Codex selected and pinned the parser, implemented local import and comparison, added and ran tests, checked the production build and browser behavior, and documented the results. Await developer review. No backend, contract, Sepolia or B08.7 work.

### B08.7 - Final integration and documentation (2026-12-20)

- **Scope** - The developer approved B08.6. Codex added scripts/checkB08.mjs as an opt-in live check, extended frontend/test/report.test.js for R12 and R20, and documented the workflow, version 1 schema, limitations, actual results and pending manual plan in README.md. No backend, registry or contract changes.
- **Reproduction** - Node.js 24.21.0 at repository root. node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js passed the existing 383/383, then 384/384 with the new integration test, zero failures, cancellations or skips. npm.cmd --prefix frontend run build passed before and after the test addition (Vite 8.4.2). Run node --env-file=backend/.env scripts/checkB08.mjs with configured provider access. Initial sandbox lookups failed. The network-enabled retry passed with the existing backend bound to a temporary loopback port and the application lookup, export, import and comparison functions.
- **Live evidence** - Appendix B T01 TX1 supported 0.1 ETH (2191 bytes). T02 TX2 supported 100 USDC with 100000000 base units and verified six-decimal Alchemy precision (3798 bytes). T06 reused the live TX1 response and fetched TX3. The linked sequence was supported while T08 continuity remained Insufficient evidence (6310 bytes). T03 reused TX1 and contradicted 5 ETH (2218 bytes). Each outcome matched expectations. For all four files, repeated reads agreed, imported results equalled the original result, reformatted JSON matched the trusted original digest, and changing the claim amount to 99 produced a mismatch.
- **Credential check** - Export uses selected public fields. All four live JSON texts passed in-memory checks against the configured Etherscan key, RPC URL and final endpoint path segment, plus checks for URLs, credential markers, raw responses and logs. No credential values were printed or recorded. This covers generated reports in these runs. Imported free text is untrusted and is not scrubbed.
- **Integrity boundary** - A reviewer needs a separately trusted digest. An attacker can replace both a file and an untrusted digest. A match does not establish truth, authorship, ownership or authentic time. School approval of Alchemy remains pending.

| B08 matrix | Evidence and expected behavior | Observed |
|---|---|---|
| R01-R05 | Appendix B T01, T02, T03, T06, T08. Preserve findings, precision, both legs and independent continuity limitation. | Pass, live data as above. |
| R06 | T09 missing evidence leaves a null reference and Insufficient evidence. | Pass, offline missing record and simulated 404 coverage. |
| R07-R09 | Same content, whitespace and property reordering retain the digest. | Pass, offline and reformatted live files. |
| R10-R14 | Amount, reason, limitation, verification time and second-leg changes alter the digest. | Pass, isolated edits in offline tests and amount edits on live reports. |
| R15 | Export and import preserve report and digest. | Pass, nine offline combinations and four live files. |
| R16-R19 | Reject malformed JSON, duplicate decoded keys, unsupported versions and numeric monetary fields. | Pass, offline negative tests. |
| R20-R21 | Preserve 10^55 + 1 wei and exclude injected credentials and provider data. | Pass, synthetic large ETH transfer and nested extras, plus live file scans. |
| R22-R23 | Compare locally with no fetch and detect a different valid digest. | Pass, offline tests and B08.6 isolated Chrome check. |
| R24 | Repeat T01 using the same evidence, keeping findings identical while time changes. | Pass, cached live TX1 response, new UTC time and different digest. |

- **Limits and next step** - The B08.7 live check uses in-memory File objects, not a manual browser session. Earlier automated Chrome checks used simulated responses or files. The developer's seven manual browser steps in README.md are all pending, including real clipboard and file picker behavior. Codex ran the tests and builds, reviewed the credential checks and recorded these results. Await developer review and actual manual outcomes. B09 has not started.

### 2026-12-21 — B08 submitted-reference limitation

- Codex moved the submitted-reference notice from JSX into buildVerificationResult. All new results include it alongside existing limitations. Two-step reports include it on the sequence and each leg. The existing UI deduplicates these notes.
- Schema version 1 remains unchanged. The added text changes the digest for otherwise identical new reports. Import preserves older files and their original digest without inserting the notice.
- Node.js 24.21.0 passed 384/384 tests with zero skips using `node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js`. The nine export cases check the exact notice. Three rendering cases now check it appears once using actual result builders. A new import test covers a simulated earlier version 1 report. `npm.cmd --prefix frontend run build` passed with Vite 8.4.2.
- No live or manual browser checks were repeated. Developer review and pending B08 manual checks remain open.

### 2026-12-21 — B08 manual results and scope review

The developer reported all 11 browser checks passed, superseding the earlier pending status. The latest automated regression run passed 384/384 and the production build passed after the submitted-reference change. Codex reviewed the diff and recorded existing results without rerunning tests or the build.

| ID | Manual check and expected behavior | Result |
|---|---|---|
| M01 | Verify T01, copy the 66-character digest and export twice. Files and UTC times agree. The file excludes the digest and credentials. | Pass |
| M02 | Import the original. Try the saved digest, one changed hex digit, a short value and an empty field. Expect match, mismatch, invalid and no comparison. | Pass |
| M03 | Reindent a copy and reorder two top-level properties. The displayed formatting changes and the digest still matches. | Pass |
| M04 | Change T01 `result.claim.amount` from "0.1" to "5". Import succeeds with a different digest and a mismatch against the original. | Pass |
| M05A | Reject unsupported report version 2. | Pass |
| M05B | Reject malformed JSON with a missing closing brace. | Pass |
| M05C | Reject a duplicate JSON property name. | Pass |
| M06 | Switch quickly between valid and invalid files. Only the latest selection controls the view. Reset comparison on selection and clear stale export controls on form edits. | Pass |
| M07A | Change a claim field during verification. The lookup cancels automatically and no late export appears. | Pass |
| M07B | Export and re-import T02 (ERC-20). Verify the submitted-reference limitation in the exported JSON and a matching digest. | Pass |
| M07C | Verify T06 (two-step ETH) with outcome Supports. Export and re-import the report and confirm a matching digest. | Pass |

- **Scope** — Project plan p. 7 covers versioned JSON export, deterministic canonicalisation and hashing, and validation before import comparison. R01–R24 and the manual results above cover these requirements. Automated and live checks document token precision, both legs and independent fund continuity. The developer did not separately report manual inspection of those fields in M07B or M07C.
- **Review** — Changes cover frontend reporting, dependencies, tests, a live check script and documentation. No backend, wallet, registry or contract changes. No outstanding B08 blocker identified. School approval of Alchemy remains a separate project dependency. Sepolia registration and recheck belong to later project acceptance.
- **Next step** — Developer review of the complete change set, including the new report modules, tests and script. No commit, push or B09 work.

### 2026-12-21 — B09.1 — Local Hardhat setup (verification blocked)

- Codex created a private ESM project in `blockchain/` with package.json, package-lock.json and hardhat.config.js. No contracts, tests, deployment configuration or application changes. Developer review pending.
- Environment was Windows x64, Node.js 24.21.0 and npm 11.19.0. Exact development dependencies are Hardhat 3.25.0, @nomicfoundation/hardhat-ethers 4.2.3 and ethers 6.18.0. The plugin requires Hardhat ^3.18.0 and ethers ^6.14.0. Solidity 0.8.30 is configured. Compiler execution remains unverified.
- From `blockchain/`, run `npm ci`, `npm ls --depth=0`, `npx hardhat --version` and `npx hardhat compile`. The initial install omitted the Windows EDR binary. After `npm cache add @nomicfoundation/edr-win32-x64-msvc@0.27.2` and retries for temporary EBUSY file locks, `npm ci --offline --no-audit` installed 61 packages including EDR 0.27.2. The CLI reported 3.25.0. Direct config import confirmed the plugin and Solidity setting. Ethers parseEther('1') returned 1000000000000000000n.
- Compilation and local network creation failed during startup. Direct loading of the installed edr.win32-x64-msvc.node reported a Windows Application Control policy block. The matching EDR WASM package returned npm 404. No security settings changed.
- npm audit reported four high severity findings related to Zod 3.25.76 (GHSA-mrhx-c7xc-m3w5). The proposed forced downgrade to Hardhat 2 was not applied. Review compatible upstream fixes when available.
- Next step is to repeat compilation and the following local check in an environment approved to run EDR. Verify chain ID, block number and available local signers before closing B09.1. B09.2 has not started.

```sh
node --input-type=module -e "import {network} from 'hardhat'; const c=await network.create(); const {ethers}=c; console.log(ethers.version,(await ethers.provider.getNetwork()).chainId,await ethers.provider.getBlockNumber(),(await ethers.getSigners()).length); await c.close()"
```

### 2026-12-21 — B09.1 — Local Hardhat setup verified on WSL 2

The previous WSL install under OneDrive stopped on EACCES while removing a Windows dependency. Leave that potentially incomplete node_modules directory unused. Codex verified a fresh temporary ext4 workspace under Ubuntu 24.04.5 LTS (Linux x64). The Windows repository remains the sole source of truth. No Git clone, credentials, contract, test files or security changes were needed.

Run in Ubuntu Bash from the existing repository root. The subshell stops on errors and keeps installation and build output outside OneDrive.

```bash
(
  set -eu
  export PATH="$HOME/.nvm/versions/node/v24.21.0/bin:/usr/bin:/bin"
  src="$PWD/blockchain"
  cd "$HOME"
  test "$(findmnt -no FSTYPE -T .)" = ext4
  test "$(node -p process.platform)" = linux
  which node npm
  node -v
  npm -v
  work=$(mktemp -d "$HOME/evidencecheck-b091.XXXXXXXX")
  cd "$work"
  pwd
  cp "$src"/{package.json,package-lock.json,hardhat.config.js} .
  test "$(npm prefix)" = "$work"
  npm ci --no-audit --no-fund
  npm ls --depth=0
  npm ls @nomicfoundation/edr-linux-x64-gnu
  ./node_modules/.bin/hardhat --version
  node --input-type=module -e "import {network} from 'hardhat'; const c=await network.create(); const {ethers}=c; console.log(ethers.version,(await ethers.provider.getNetwork()).chainId,await ethers.provider.getBlockNumber(),(await ethers.getSigners()).length); await c.close()"
  ./node_modules/.bin/hardhat compile
  for f in package.json package-lock.json hardhat.config.js; do cmp "$src/$f" "$f"; done
)
```

- Node.js 24.21.0 and npm 11.19.0 installed 61 packages. npm warned about esbuild 0.28.2 postinstall script approval. No audit rerun or dependency changes. The earlier Zod advisory remains open.
- Hardhat 3.25.0, hardhat-ethers 4.2.3 and ethers 6.18.0 loaded. An initial inline command had invalid import quoting. The corrected probe confirmed the loaded EDR Linux x64 GNU binary (0.27.2), chain ID 31337, block 0 and 20 local signers. The in-memory connection was closed.
- Hardhat downloaded native and WASM solc 0.8.30. Native --version reported 0.8.30+commit.73712a01.Linux.g++. Both initial and cached compile commands exited 0 with "No contracts to compile". This verifies setup readiness only. No Solidity source was compiled. All three copied files matched the originals byte for byte after verification.
- Pending developer review. For later approved B09 work, edit only the canonical repository. Refresh explicit source and test inputs one way into Linux scratch space, using a fresh directory after deletions or dependency changes. Never sync generated output back. B09.2 has not started.

### 2026-12-22 — B09.2 — Registry storage and lookup

- The developer approved B09.1. Codex added `blockchain/contracts/EvidenceRegistry.sol` and `blockchain/test/EvidenceRegistry.test.js` in the canonical repository. A private bytes32 mapping stores Registration fields submitter, timestamp and exists. The external view function lookup returns exists, submitter and timestamp in that order. Unwritten keys use Solidity defaults. There is no write function yet.
- C01 uses the built-in Node.js test runner and strict assertions with the existing Hardhat Ethers plugin. No new dependencies. It deploys a fresh registry on an in-memory Hardhat network, queries a nonzero digest and checks false, ethers.ZeroAddress and 0n separately. The test closes the connection afterward.
- Reproduce from the repository root in Ubuntu WSL 2 using the verified B09.1 workspace below. For a fresh B09.1 workspace, substitute its path in the cd command.

```bash
(
  set -eu
  export PATH="$HOME/.nvm/versions/node/v24.21.0/bin:/usr/bin:/bin"
  src=$PWD/blockchain
  cd ~/evidencecheck-b091.bOoMSNDe
  test $(findmnt -no FSTYPE -T .) = ext4
  for f in package.json package-lock.json hardhat.config.js; do cmp $src/$f $f; done
  mkdir -p contracts test
  for f in contracts/EvidenceRegistry.sol test/EvidenceRegistry.test.js; do cp $src/$f $f; cmp $src/$f $f; done
  ./node_modules/.bin/hardhat compile
  node --test test/EvidenceRegistry.test.js
)
```

- Observed on WSL ext4 with Hardhat 3.25.0. All five file comparisons passed. Hardhat compiled one Solidity source with solc 0.8.30 targeting Prague. C01 passed 1/1 with zero failures, cancellations or skips. This verifies an actual contract deployment and unknown-digest lookup locally. Registered records and duplicate protection remain untested and unimplemented. Await developer review before B09.3.

### 2026-12-22 — B09.3 — Registration and duplicate protection

- The developer approved B09.2. Codex added register(bytes32 digest) to blockchain/contracts/EvidenceRegistry.sol. The function checks the digest's exists flag before the only write. A duplicate reverts with "Digest already registered" regardless of caller, so it cannot overwrite the first record. A new record stores msg.sender, block.timestamp and true.
- C01 remained unchanged. Codex added C02–C07 in blockchain/test/EvidenceRegistry.test.js. Each test uses a fresh local deployment. The registration helper uses a different signer from the deployer to distinguish the submitting wallet from the deployment account.
- Reproduce with the B09.2 WSL commands above. All five file comparisons passed in the verified Ubuntu ext4 workspace. Hardhat compiled one Solidity file with solc 0.8.30 targeting Prague. Node reported 7/7 passed, zero failures, cancellations or skips.

| Test | Observed result |
|---|---|
| C01 | Unknown digest returned false, zero address and zero timestamp. |
| C02 | Registration receipt status was 1. |
| C03 | Lookup returned exists equal to true. |
| C04 | Stored submitter matched the registering signer. |
| C05 | Stored timestamp equalled the timestamp of the block retrieved from the transaction receipt. |
| C06 | The submitting wallet's retry reverted with the expected duplicate reason. |
| C07 | A different wallet's retry reverted with the same reason. |

- Scope and next step — C06 and C07 verify rejection. Direct before-and-after comparisons of all original fields remain for C08 and C09 in B09.4. Await developer review. No Sepolia or frontend work.

### 2026-12-22 — B09.4 — Registry test matrix

- Codex extended blockchain/test/EvidenceRegistry.test.js with C08–C11 and exposed the existing Ethers instance from the test helper. The contract and dependencies were unchanged.
- Reproduction in Ubuntu WSL 2 follows B09.2. In the existing ext4 workspace, package.json, package-lock.json, hardhat.config.js and the contract matched the canonical files. Only the test file was copied and compared. Hardhat reported "No contracts to compile" for the unchanged contract. Run `node --test test/EvidenceRegistry.test.js` in that workspace.
- First run passed 10/11. C10 failed a strict deep comparison of two Ethers Result objects with matching displayed values. Codex changed the comparison to check each named field directly, copied and verified the corrected test file and reran the entire suite. Final result was 11/11 passed, zero failures, cancellations or skips.

| Tests | Observed result |
|---|---|
| C01–C07 | All seven previous checks passed, including both duplicate rejection reasons. |
| C08 | Same-wallet retry reverted. Existence, submitter and timestamp remained unchanged. |
| C09 | Different-wallet retry reverted. All three original fields remained unchanged. |
| C10 | The same wallet registered a second distinct digest. Its address and block time matched, and all fields of the first record were preserved. |
| C11 | The all-zero bytes32 digest changed from absent to present with the expected signer and registration block timestamp. |

- Local contract tests only. Await developer review before B09.5.

### 2026-12-22 — B09.5 — Clean reproduction and scope review

- The developer approved B09.4. Codex reviewed the contract, test suite, Hardhat configuration, manifest, lockfile and B09 documentation against the approved plan. Codex ran the checks below and updated README.md and DEVLOG.md. No implementation or dependency changes.
- Reproduce with the README section "Reproduce the local contract tests". Ubuntu 24.04 on WSL 2 used Linux Node.js 24.21.0 and npm 11.19.0. A new ext4 directory ~/evidencecheck-b095.zQvSzbxI started without node_modules, artifacts or build cache. Only the five listed inputs were copied. Shared npm and compiler caches remained available. npm ci --no-fund installed 61 packages and audited 62. All five inputs matched the repository byte for byte after the run. No installation occurred in OneDrive.
- Hardhat 3.25.0 compiled EvidenceRegistry.sol with solc 0.8.30 targeting Prague. The suite used hardhat-ethers 4.2.3, ethers 6.18.0 and @nomicfoundation/edr-linux-x64-gnu 0.27.2. All 11 tests passed with zero failures, cancellations or skips.
- Windows Node.js 24.21.0 ran `node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js` once from the repository root. All 384 passed with zero failures, cancellations or skips. One `npm.cmd --prefix frontend run build` succeeded with Vite 8.4.2 and 191 modules transformed. Both commands used existing dependencies. No live provider or browser checks were run.

| Plan reference | Review and evidence |
|---|---|
| Pages 4 and 6 | Locked Hardhat 3 and ethers v6 toolchain reproduced the Sprint 2 local tests. Node's built-in runner invokes Hardhat directly without another test framework. |
| Pages 5 and 7 | The digest keys a private mapping. C01–C05 confirmed missing-record defaults, registration, lookup, sender and block time. The contract stores no report and exposes no update or removal operation. Knowledge of the digest allows first registration and does not prove authorship, ownership or truth. |
| Pages 7 and 10 | C06–C09 confirmed rejection for both wallets and preservation of every original field. C10 and C11 covered independent keys and the zero digest. All observed local outcomes matched the test plan. |
| Pages 5–7 and 10 | Sepolia registration, references, wallet/network feedback and rechecking an imported report against a live record remain outside B09. Local tests do not establish end-to-end Sepolia behavior. |

- Open warnings — npm again reported four high-severity findings. The earlier detailed audit identified Zod 3.25.76 (GHSA-mrhx-c7xc-m3w5) and proposed a breaking Hardhat downgrade. npm also warned about esbuild 0.28.2 postinstall approval. No forced fix or policy change was applied. Track compatible fixes. Windows EDR and OneDrive limitations remain, but the verified Linux workflow avoids both.
- No technical blocker identified for local B09 acceptance. Developer review of the complete change set remains pending. Earlier school approval of Alchemy is a separate open project dependency. No Sepolia deployment, B10 work, commit or push.

### 2026-12-22 – B10.1 – Dependency review and temporary risk acceptance

- The developer explicitly accepted the Zod risk temporarily for controlled local development and Sepolia testing only. The npm lockfile audits reported four high findings in blockchain tied to Zod 3.25.76 (GHSA-mrhx-c7xc-m3w5) and zero in frontend. Excessive validation input can exhaust memory in the tooling process. Hardhat and hardhat-ethers still require Zod 3. No compatible fix was identified. No forced downgrade, dependency override or esbuild script approval was applied.
- Use reviewed local inputs and a trusted RPC endpoint. Reassess when compatible fixes appear or before expanding usage. The separate school decision on Alchemy archive access remains pending. Sepolia does not require archive access. Confirm any provider approval requirements before live use.

### 2026-12-22 – B10.2 – Safe deployment preparation

- Codex added blockchain/scripts/deploy.js, blockchain/test/deploy.test.js and README instructions. The script reuses ethers and the Hardhat artifact. It requires explicit opt-in, an HTTPS endpoint, an absolute encrypted keystore path and non-terminal password input. It queries eth_chainId before credential access, pins the transaction to Sepolia (11155111), suppresses raw provider and signer errors and checks the receipt after one confirmation.
- Windows Node.js 24.21.0 from the repository root: node --test --test-isolation=none blockchain/test/deploy.test.js passed 4/4. D01 covered missing configuration, opt-in, HTTPS, path and terminal guards. D02 rejected Mainnet, a local chain and malformed replies without starting deployment. D03 checked error redaction. D04 simulated successful and failed receipts. Running node blockchain/scripts/deploy.js without arguments also stopped at the opt-in guard.
- Tests replaced the connection with a stub. A separate offline ethers provider check confirmed the static chain ID setting. No real RPC, keystore decryption, signing, wallet creation or deployment. Reused B09 and migration results. No changes to dependencies, Hardhat configuration, contract or application.
- Next: developer review. Before separately authorized B10.3, verify the provider, artifact, protected test account, balance and fees. Independently confirm deployed bytecode and lookup after deployment.

### 2026-12-22 – B10.3A – Sepolia RPC readiness

- The developer approved B10.2. Codex verified https://ethereum-sepolia-rpc.publicnode.com against [PublicNode's Sepolia listing](https://ethereum.publicnode.com/?sepolia=). At 07:52:21 UTC, unauthenticated HTTPS JSON-RPC POST requests returned HTTP 200. eth_chainId returned 0xaa36a7 (11155111). eth_getBlockByNumber with ["latest", false] returned block 12388371 (0xbd0813), timestamp 2026-12-22 07:52:12 UTC, 194 transactions.
- At 07:52:41 UTC, https://sepolia.drpc.org returned HTTP 200 for eth_getBlockByNumber with ["0xbd0813", false]. Number, timestamp, transaction count and both hashes matched. The initial alternate hostname ethereum-sepolia.drpc.org returned HTTP 404 and was discarded.
- Block hash: `0xcf01a347529133ad29047c00a91ec313dd1a8ed3ffe12d1efae89e1763f333b0`. Parent hash: `0x8da3085b24ad5ed75d577120a27824eeab21008b304fe4bb32c73a2c51d83ce2`.
- CORS probe using Node fetch with Origin http://localhost:5173: OPTIONS requested POST and content-type. HTTP 204 allowed GET, HEAD, OPTIONS, POST and content-type. Preflight and both JSON POST responses included Access-Control-Allow-Origin: * and Access-Control-Allow-Credentials: true. Use requests without credentials, since wildcard origin does not support credentialed browser access. Header compatibility passed. Actual browser integration remains untested.
- This sample confirms read access at one point in time. It does not establish finality, independent upstream infrastructure, uptime, rate limits or transaction support. The provider can observe request metadata and public query parameters. Recheck the chain and provider availability before any separately approved deployment. No wallet, keys, transactions, dependency changes or deployment.

### 2026-12-22 – B10.3B – Manual wallet creation procedure prepared

- The developer approved B10.3A. Codex prepared blockchain/scripts/create-sepolia-wallet.sh and manual README instructions. The script requires explicit opt-in and matching nonempty hidden inputs. It pipes the password to ethers, creates a fresh private directory (700), writes encrypted JSON exclusively (600) and prints only the public address on success.
- In the B09.5 WSL workspace, Bash syntax and both embedded Node module syntax checks passed. Invoking without the flag stopped before prompting. Linux Node 24.21.0 resolved the ESM ethers import to the local package and reported 6.18.0, matching the manifest and lockfile. A separate CommonJS version probe reported 6.17.0. The script uses ESM only.
- Preparation only. No existing wallets or credentials accessed. Creation, password entry, encryption and resulting file permissions remain untested pending developer review and manual execution. No installation, deployment, commit or push.

### 2026-12-22 – B10.3C – Read-only deployment preflight

- The developer reported creating the dedicated wallet (directory 700, file 600) and receiving a Google Cloud Faucet success notice. Codex checked only public address `0x1D35b2E18936a0e792624f6fEee5A70c58d9154b`. Neither the keystore nor credentials were accessed. The balance confirms funding, not its source or control of the address.
- In the B09.5 WSL workspace, cmp matched the Solidity source, Hardhat config, manifest and lockfile against the repository at HEAD 7c33f7f. The sole source embedded in Hardhat's standard JSON input matched the Solidity file. Recompiling that input in memory with cached native solc 0.8.30+commit.73712a01 (Prague) reproduced the artifact ABI, creation bytecode (972 bytes) and runtime bytecode (944 bytes) exactly.
- Keccak-256 creation: `0x4343720802bc3fe7cd490a462727f89b41e20bfb5d6735e25ecc374b48274e1d`. Expected runtime: `0x3e34adef05b34cd2ae1c5afdc5250fe1d678dedc4fd25bb0bba22d186a04a15e`.
- First PublicNode sample at 08:06:47 UTC, block 12388440: 0.05 Sepolia ETH, 1,681,672 gas and 109,379 wei/gas. Cross-check at 08:07:09–11 UTC: https://sepolia.drpc.org and https://ethereum-sepolia-rpc.publicnode.com both returned chain 11155111, block 12388442 (`0xc62764dcdaf80e65dedc1d7d915e588c023d6b369704f3e0a1b03c976a87adbf`), balance 0.05 ETH at that height, empty account code and pending nonce 0.
- Both providers returned 1,681,672 gas for eth_estimateGas with the public sender, artifact creation bytecode, zero value and no recipient. Base fee 106,431 plus suggested priority fee 2 matched eth_gasPrice of 106,433 wei/gas. Estimated cost 0.000000178985395976 ETH. At twice base plus tip (212,864 wei/gas), the estimated gas limit would require 0.000000357967428608 ETH, leaving 0.049999642032571392 ETH. Sufficient at sampling time. Actual gas and fees may change. The script obtains fresh estimates and does not enforce this sample as a spending cap.
- No signing, transaction submission or deployment. Developer approval pending.

#### Manual deployment only after separate approval

Recheck network, balance, fees and account activity immediately beforehand. Confirm the keystore belongs to the public address above using your saved creation result. The script does not check the signer address or pause before sending. Use a private WSL terminal without recording. Stop if anything differs. The following block sends a real Sepolia deployment when run.

```bash
(
  set +x
  set -euo pipefail
  ulimit -c 0
  unset NODE_OPTIONS NODE_DEBUG password
  cd "$HOME/evidencecheck-b095.zQvSzbxI"
  export PATH="$HOME/.nvm/versions/node/v24.21.0/bin:$PATH"
  src=/mnt/c/Users/aamod/source/EvidenceCheck/blockchain/scripts/deploy.js
  mkdir -p scripts
  cp -n "$src" scripts/deploy.js
  cmp "$src" scripts/deploy.js
  sha256sum -c <<'CHECK'
412407156dc0d9d30ef43b86e3161e4f7d707e6a73ad58eeefbcd0907836e2c8  artifacts/contracts/EvidenceRegistry.sol/EvidenceRegistry.json
b18eb86217940058ad6454587e3352e97039077bd22b344a6b5f2d01e3fa6380  scripts/deploy.js
CHECK
  export SEPOLIA_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
  export SEPOLIA_KEYSTORE="$HOME/.evidencecheck-sepolia/deployer.json"
  IFS= read -rs -p "Keystore password: " password </dev/tty
  printf '\n' >&2
  printf '%s' "$password" | node scripts/deploy.js --deploy-sepolia
)
```

Save the public transaction hash immediately. After confirmation record the contract address and block. Independently verify receipt status, sender, runtime hash and lookup. On any failure or timeout check account activity before retrying.

### 2026-12-22 – B10.3E – Independent Sepolia deployment verification

The developer manually deployed EvidenceRegistry. At 08:14:52 UTC Codex independently queried https://ethereum-sepolia-rpc.publicnode.com and https://sepolia.drpc.org using read-only JSON-RPC. Both reported head 12388480 and agreed on every field below.

| Check | Observed result |
|---|---|
| eth_chainId and transaction chain ID | 11155111 (Ethereum Sepolia) |
| eth_getTransactionByHash and eth_getTransactionReceipt | Both identified `0xc6998a859f9b7d1c5a6e03521816d9cab00ca8dfed692dcc3aaf161713c36d05` |
| Sender in transaction and receipt | `0x1D35b2E18936a0e792624f6fEee5A70c58d9154b` |
| Creation | Null recipient, nonce 0, value 0, receipt status 1 |
| Contract address | `0xD35C872A6Bd7D36065c36EE2b54e807561B0953C` |
| Block in transaction and receipt | 12388467, `0x8fa3c904796f3f832154749e5727b0431f3c7eeda015e82a93ffd197ed91d07e` |
| Actual fee | 1,667,272 gas × 119,562 wei/gas = 199,342,374,864 wei (0.000000199342374864 Sepolia ETH) |
| eth_getBalance | 0.05 ETH at 12388466, 0.049999800657625136 ETH at both 12388467 and 12388480. The decrease exactly matched the fee. |

- The WSL artifact SHA-256 matched B10.3C (`412407156dc0d9d30ef43b86e3161e4f7d707e6a73ad58eeefbcd0907836e2c8`). Transaction input matched its 972-byte creation code. At block 12388480 eth_getCode matched its 944-byte runtime byte for byte, Keccak-256 `0x3e34adef05b34cd2ae1c5afdc5250fe1d678dedc4fd25bb0bba22d186a04a15e`.
- At the same block, eth_call using the artifact ABI for lookup(bytes32) with 32 zero bytes returned exists=false, submitter=0x0000000000000000000000000000000000000000 and timestamp=0 on both endpoints. This confirms absence for that digest only.
- No keystore access, signing, registration or redeployment. No finality check or explorer source publication. Await developer review before wallet integration.

### 2026-12-22 – B10.4 – Optional MetaMask connection

- The developer approved B10.3. Codex added WalletConnection.jsx after report import, wallet.js and focused tests. The wallet owns its state outside the verification form. Only a click requests eth_requestAccounts from the injected window.ethereum provider with the MetaMask marker. No automatic connection or network switch. The marker is a compatibility hint and cannot authenticate the extension. Multiple-provider selection is outside this step.
- After approval, eth_accounts and eth_chainId supply the selected address and network. Only a valid account on chain 11155111 gets isSepolia=true. Account and chain events immediately clear the previous result while refreshing. A revision counter discards superseded replies. Disconnect, revoked access, errors and unmount invalidate the session and remove its listeners. B10.5 must recheck the account and network immediately before any registration.
- Windows Node 24.21.0: node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js passed 393/393, including nine new tests in frontend/test/wallet.test.js. Static rendering covered the separate button, form and import. Mock provider cases covered missing or incompatible injection, allowed methods, cancellation, errors, changes, late replies, disconnection and cleanup. npm.cmd --prefix frontend run build passed (Vite 8.4.2, 193 modules). No new dependencies, signing, transactions or registration.
- Pending developer browser checks: load without a prompt, try missing MetaMask, reject then retry, confirm the full address, switch between Mainnet and Sepolia, change accounts, revoke site access and reconnect. Verify that wallet changes preserve the claim, result, export and imported report. Automated checks used no live wallet.

### 2026-12-22 – B10.4 acceptance and B10.5 – Optional digest submission

- The developer approved B10.4 and reported 11/11 manual browser tests passed. W01–W04 passed for no automatic prompt, missing MetaMask, rejected access and Sepolia connection. W05–W09 passed for Mainnet switch, Sepolia return, account change, revocation and reconnection. W10–W11 passed for export/import without a wallet and preserved results on network changes.
- Codex added registry.js and connected Register digest to the completed export in WalletConnection.jsx. The existing verification abort signal invalidates the export on edits and new lookups. The app recalculates the digest from the immutable file, checks the account and Sepolia chain, calls lookup on the B10.3E address and rechecks the account, chain, provider session and report before requesting register(bytes32). No JSON or timestamp changes.
- A synchronous lock prevents parallel requests. Rejection releases the lock for explicit retry. Existing records, duplicate reverts, submissions and ambiguous send errors block repeat submissions for that digest until page reload. A wallet prompt already handed to MetaMask cannot be withdrawn by the app. Reject it if the selection changes. The contract still enforces uniqueness across tabs and users.
- Windows Node 24.21.0: node --test --test-isolation=none frontend/test/registry.test.js passed 7/7. Mock tests checked exact calldata, preservation, double clicks, stale reports and wallet changes, duplicates, malformed responses, cancellation and send failures. The full node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js run passed 400/400 with zero skips. npm.cmd --prefix frontend run build passed (Vite 8.4.2, 194 modules).
- No live registration, signing, contract or dependency changes. Await developer review. Receipt confirmation and registration references remain for B10.6.

### 2026-12-22 – B10.5 correction – Completed report lifetime

- Developer review identified that App cleared the controller when verification finished. The earlier stale-report test manually aborted a signal and missed this lifecycle error. Before the fix, editing the form during a delayed lookup produced one unexpected mock eth_sendTransaction request.
- App now retains the controller after completion. resetFeedback synchronously aborts it on a form change or a new submission before validation. Only the current verification can clear loading. Export generation and wallet logic are unchanged.
- The new registry.test.js regression exercises App's submit and change handlers, the completed export passed to WalletConnection and the registration checks. Vite substitutes in-memory React hooks. FormData, evidence retrieval and the wallet provider are simulated. Both paths invalidated the signal immediately and produced zero send requests when the lookup resumed. Resubmission produced a new active signal.
- Windows Node 24.21.0: focused registry tests passed 8/8. The full node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js run passed 401/401 with no skips. npm.cmd --prefix frontend run build and git diff --check passed. No live wallet or browser test. Already opened wallet prompts still require manual rejection. Await developer review.

### 2026-12-22 – B10.6 – Registration confirmation and reference

- The developer approved the B10.5 lifecycle correction. Codex updated registry.js and WalletConnection.jsx to retain each submitted hash, original sender and digest independently of the current form and wallet. Entries live in page memory only. RegistrationStatus.jsx reuses the copy control from Result.jsx.
- confirmation.js reads PublicNode Sepolia once per submission and on explicit status checks. It verifies chain ID, transaction and receipt identity, sender, destination, exact register calldata, execution status and block identity. A lookup at the receipt block must confirm existence, submitter and block timestamp. One inclusion check does not establish finality. A provider unable to serve the block can return an unavailable result.
- Pending, failed, unavailable and mismatched results produce no reference. Confirmation enables copying a separate JSON object with chainId, contractAddress, digest and transactionHash. No report mutation, automatic resubmission or wallet fallback.
- Windows Node 24.21.0: node --test --test-isolation=none frontend/test/confirmation.test.js frontend/test/registry.test.js passed 16/16 with mocks. After tightening block validation, node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js passed 409/409 with no skips. npm.cmd --prefix frontend run build passed (Vite 8.4.2, 196 modules). Tests included context changes during approval, exact reference fields, pending rechecks, failed receipts, RPC errors and mismatched transaction or lookup data.
- No live registration, browser clipboard testing, dependency changes or B10.7 work. Await developer review.

### 2026-12-22 – School approval and historical ERC-20 precision

- The developer confirmed school approval on 22 December 2026. This resolves earlier pending approval entries. Alchemy supplements Etherscan only for historical Mainnet token precision. Etherscan remains the primary transaction, receipt, log and timestamp source. Use public blockchain data and backend-only credentials within the confirmed free allowance. No paid services or scope expansion.
- Codex corrected backend/src/archiveRpc.js. A request failure at the configured Alchemy Mainnet host now leaves decimals null and precision unverified. The existing ERC-20 verifier then returns Insufficient evidence. There is no current-state fallback. An Etherscan technical error still gives HTTP 502 without a verdict. Other archive providers retain their existing technical error handling.
- Seven Alchemy regression cases reproduced the original failure. After correction, Windows Node 24.21.0 passed 63/63 tests with node --test --test-isolation=none backend/test/archiveRpc.test.js backend/test/server.test.js backend/test/etherscan.test.js and 415/415 with node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js. Mocked cases covered timeout, rate limit, access denial, block lookup and failures at both historical boundaries. The endpoint test retained receipt logs and left the amount check unresolved. A separate token-route test confirmed Etherscan HTTP 429 still gives HTTP 502 without an Alchemy request.

#### Findings for the final report

- Reused B05 live T02: TX2 supported the 100 USDC claim with six matches. Alchemy returned six decimals at blocks 25523469 and 25523470. B08 independently recorded 100000000 base units and a 3798-byte JSON file. The exported report preserved its digest through import and reformatting. Changing the amount broke the match.
- Agreement at the two canonical block boundaries supports this conversion but cannot exclude a temporary change within the block. Missing historical precision leaves the claim unresolved. The simulated outage tests establish this behavior without deliberately disrupting the live service.
- Evidence still needed: no separate migration M05 live T02 record was located in the repository or the M05 WSL build workspace. The earlier B05 and B08 manual checks named M05 are unrelated. The single post-correction live T02 check is pending confirmation of free capacity for up to three Etherscan and four Alchemy requests. No live calls were made during this review.

### 2026-12-22 – Post-correction live T02 – PASS

- Before the run the developer confirmed both dashboards: Alchemy 1,794 of 30,000,000 CU used and Etherscan FREE API PLAN with 99,988 daily calls remaining. These are pre-test figures. Actual CU consumption was not measured.
- At 09:24:21 UTC Codex completed one Appendix B T02 check using the TX2 inputs from scripts/checkB08.mjs through lookupDirect and the corrected local backend. The full multi-case script was not run. TX2: `0x7cf858b6350d6b9eae281dfb84da0f880f3671b4af36d06b4887055530dd67d5`.
- Enforced and observed exactly 3 Etherscan requests (transaction, receipt, block) and 4 Alchemy requests (chain ID, block and two canonical block-hash eth_call reads of decimals()). All seven responses and the backend returned HTTP 200. No redirects, retries, additional live tests or paid services.
- Expected and observed **Supports** for 100 USDC on Ethereum Mainnet. Contract, sender, recipient, amount, execution and time window all matched. The event contained exactly 100000000 base units. Alchemy verified six decimals at both parent block 25523469 and transaction block 25523470. No current-state substitution.
- Final report: the corrected success path agrees with B05 and B08. The offline outage regressions separately establish Insufficient evidence when historical precision cannot be retrieved. Two equal block-end readings cannot exclude a temporary intra-block change.

### 2026-12-23 – Direct registration acceptance and B10.7 report recheck

- The developer reported a successful live direct Sepolia registration and R01–R05 passed. The direct transaction hash was not supplied in this review. No new registration was attempted.
- Separate R04 observation: [delegated transaction](https://sepolia.etherscan.io/tx/0x622b397a7560ba6415b1ececf73dc2adbdec6da8115f5c93cf1a9b1435308722) in block 12394527 was type 4 with a successful receipt. An earlier read-only diagnosis found that the digest was absent in the preceding block and registered to the expected sender in the execution block. The outer target was MetaMask Delegation Manager and the selector was 0xcef6d209. The internal call reached EvidenceRegistry, but the outer target, calldata and receipt destination failed the direct confirmation requirements. Delegated calls remain unsupported. No trace service or other RPC dependency was added.
- Codex added ReportRecheck.jsx and recheck.js, reused strict duplicate-aware JSON parsing and the existing PublicNode reader, and retained every direct confirmation check. The saved four-field reference can be pasted or loaded as JSON. The latest lookup uses its original digest. The sender and timestamp must match the historical record and transaction block. Only a verified direct link permits a match or digest mismatch. A missing record, invalid reference and unavailable evidence have separate outcomes.
- Original report text remains local and unchanged. Reference edits invalidate pending results. A newly loaded report resets the recheck panel. No wallet, signing or backend is required.
- Windows Node 24.21.0: node --test --test-isolation=none frontend/test/recheck.test.js frontend/test/confirmation.test.js passed 13/13. The full node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js run passed 421/421 with zero skips. npm.cmd --prefix frontend run build passed (Vite 8.4.2, 198 modules). Tests used mock RPC responses, including malformed references, changed amounts, equivalent JSON formatting, missing data and delegated calls.
- Await developer review and manual I01–I08 in README.md. No live B10.7 requests, new packages, transactions, commit or push.

### 2026-12-23 – B10.7 I06 – Contract creation reference correction

- The developer observed Evidence unavailable when using the registry deployment transaction hash. Both new mock regressions reproduced this independently for tx.to and receipt.to. Calling getAddress(null) threw before the direct-call mismatch could be reported.
- confirmation.js now treats either explicit null destination as a mismatch, which recheckReport maps to Invalid reference. A missing receipt still follows the existing pending or unavailable path. All direct registration checks remain in place.
- Both regressions failed before the fix and passed afterward. Node tests with --test-isolation=none passed 15/15 for confirmation and recheck and 423/423 across backend and frontend. The frontend production build passed. Manual browser retest of I06 remains pending.

### 2026-12-23 – B10.8 – Final acceptance and scope review

**Decision proposed: accept B10 for direct Sepolia registrations.** No unresolved implementation blocker was identified for that scope. Developer approval is pending. This entry closes the earlier pending I06 retest and records the direct transaction details supplied after B10.7.

#### Live direct registration and manual results

The developer reported W01–W11 (11/11), R01–R05 (5/5, direct workflow) and I01–I08 (8/8) passed. The fixture was the saved report with its separate registration reference. The following identifiers came from the developer, with no repeat live requests during B10.8.

| Field | Direct registration |
|---|---|
| Network | Ethereum Sepolia, 11155111 |
| Registry | `0xD35C872A6Bd7D36065c36EE2b54e807561B0953C` |
| Transaction | [`0x00b3735b8588976aed81e2a9b8f0fcfd222d140a66901612942a2d25d3410d81`](https://sepolia.etherscan.io/tx/0x00b3735b8588976aed81e2a9b8f0fcfd222d140a66901612942a2d25d3410d81) |
| Original digest | `0x0b9f1b72e38c7fab02e093b82c00a1e732fe43bd051958d3b7e37e520c5e0fec` |

| Test | Developer action | Expected and observed | Result |
|---|---|---|---|
| I01 | Original report and correct reference | Direct registration verified and digest matched | Pass |
| I02 | Modify whitespace | Canonical digest still matched | Pass |
| I03 | Change the claim amount | Digest mismatch against the original registration | Pass |
| I04 | Supply an unregistered digest | No record found | Pass |
| I05 | Supply the wrong chain ID | Invalid reference | Pass |
| I06 | Substitute the deployment transaction hash | Invalid reference after the null-destination fix. First run incorrectly returned unavailable. | Pass on retest |
| I07 | Disconnect the network | Evidence unavailable | Pass |
| I08 | Clear the reference during a pending check | No stale result appeared | Pass |

#### Review against the approved plan

- Pages 5–7: Mainnet evidence remains separate from Sepolia. Wallet access is explicit and optional. The current report file is hashed locally, checked for replacement and submitted as a digest only. The app checks account, chain and existing records before requesting a transaction. Cancellation, failure, pending and unavailable outcomes are separate. No automatic resend occurs.
- Pages 5, 7 and 10: confirmation checks direct calldata, sender, target, successful receipt, block and registry data. Recheck needs no wallet. It uses the original digest for lookup, validates the referenced transaction and compares the recomputed report digest. I01 and I03 establish the required live recheck and changed-report detection. Automated tests also cover key order.
- Pages 7 and 10: B09 C06–C09 established duplicate rejection for the original and a different wallet and preservation of the first record. B10.3E independently matched deployed runtime bytecode. Mock tests cover frontend duplicate prevention. The available R01–R05 summary does not separately identify two live wallet retries. No additional transactions were requested.
- Final offline verification on Windows Node 24.21.0: `node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js blockchain/test/deploy.test.js` passed 427/427 (423 application and 4 deployment guard tests), zero failures or skips. `npm.cmd --prefix frontend run build` passed with Vite 8.4.2 and 198 modules. The 11/11 B09 Hardhat results were reused separately.

#### Limitations and handover

- The earlier type 4 EIP-7702 transaction is a separate successful on-chain write with an unsupported outer call. It is excluded from the direct pass. No checks were relaxed and no trace provider was added. Reject delegated prompts and review existing activity before retrying.
- Confirmation checks inclusion only. PublicNode availability and historical state access affect rechecks. Page memory is temporary. Keep the report and trusted reference separately. A digest match cannot establish truth, authorship, ownership or the original verification time. The first submitter may be anyone who knows the digest.
- B10.1's temporary Zod risk acceptance remains limited to controlled local development and Sepolia testing. The esbuild installation warning remains documented. The school approved Alchemy for Mainnet historical precision on 22 December. B11 evaluation and B12 handover remain separate.
- Codex reviewed the implementation and consolidated evidence in README.md and DEVLOG.md. B10.8 introduced no runtime changes, dependencies, live tests, transactions or deployments. Await developer approval before version-control actions.

### 2026-12-23 – B11.1 – Temporary reviewer service preparation

- The developer approved B10 and temporary Render Free preparation. Codex created local branch reviewer-deployment at b6eeb14e4eb6228658fc82dfa1da8c3d24b4fd7d. README.md records the single-service setup, environment requirements, access checks and removal procedure. No service was created or published.
- backend/src/reviewer.js serves the production entry page and referenced JS/CSS from memory behind HTTP Basic authentication, including protection for API and health routes. Render provides HTTPS externally. Use the default TCP health probe. The reviewer process requires server environment configuration. It does not load backend/.env. The existing loopback development server and the reviewer entry point share handleRequest. No verification rules, report schema, contract, dependency, wallet or RPC changes.
- The process shares a ten-failure login budget per minute, one active API lookup, a one-second cooldown, ten lookups per rolling minute and 100 per rolling day. A two-step lookup consumes two slots. Etherscan remains primary. Only eligible ERC-20 precision checks call Alchemy. Counters reset on process replacement. Login throttling can temporarily lock out legitimate users. Monitor actual free quotas, including Alchemy compute units and Render bandwidth. Basic authentication requires a private channel for the shared password and HTTPS during use.
- Windows Node 24.21.0: node --test --test-isolation=none backend/test/reviewer.test.js passed 7/7. Mocked cases covered required settings, fail-closed startup, authentication on every route category, static file restrictions, provider separation, login throttling, concurrency, cooldown and rolling quotas. node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js blockchain/test/deploy.test.js passed 434/434 with zero failures or skips. npm.cmd --prefix frontend run build passed (Vite 8.4.2, 198 modules).
- A loopback smoke check using the production build and synthetic environment returned 401 anonymously and 200 with correct credentials for /, /health and both hashed JS/CSS assets. No test credential values or credential variable names were found in those responses. No live provider calls, private credential access, new packages, paid services, deployment, commit or push. Actual Render build, HTTPS, browser authentication and idle restart behavior remain unverified. Await developer review.

### 2026-12-23 – B11.2 – Vercel Hobby reviewer preparation

- The developer reported mandatory card verification blocked Render. Codex adapted reviewer-deployment at 151b751. Local main remains at b6eeb14. No deployment, publication, Vercel account access, dependency installation or paid service. No changes to claim verification, report format, wallet logic, Sepolia contract or local development commands.
- Vercel uses the repository root, Other preset and Node 24.x. A single api/reviewer.mjs function reuses the authenticated B11.1 handler and serves the private Vite build via includeFiles. Only robots.txt goes in the static output. The root package manifest pins the Node major without packages. The frontend install and build commands unset the four server credentials. README.md documents a clean commit snapshot, production settings, firewall, private login, readiness checks and teardown.
- Chosen safeguards: an absolute UTC start with a 60-minute window, one active lookup per warm instance, one-second cooldown, 10/minute and 30/window. This bounds one instance to 90 Etherscan and 120 Alchemy requests at most. Compute units depend on methods. A separate instance receives fresh counters. The test admitted a 31st lookup on the second instance while the first remained limited. Both and a new cold instance refused access at expiry. Vercel Hobby's fixed-window WAF rule is recommended for all paths, 60 requests per IP per 600 seconds. It counts by region and is not provisioned by this branch. There is no durable global counter. Require verified free-only capacity, supervision and an account-level cap if a hard ceiling is necessary.
- Node 24.21.0 local checks: node --test --test-isolation=none backend/test/reviewer.test.js passed 11/11. The full node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js blockchain/test/deploy.test.js run passed 438/438 with zero skips. npm.cmd --prefix frontend run build passed (198 modules). Tests exercised configuration values, simulated rewrites, invalid configuration, authentication and multiple isolated instances.
- A loopback check exercised the default function export with synthetic settings and the actual production build. Original and simulated rewritten routes returned 401 anonymously and 200 when authorized for HTML, JS, CSS and health. Back-to-back malformed API probes initially returned 400 then 429 as the cooldown applied. Spacing them by 1.1 seconds yielded 400 for both. No private env file or live evidence provider was used.
- Await developer review. Vercel CLI/build packaging, deployed rewrite behavior, HTTPS, WAF enforcement and dashboard allowances remain unverified. No commit, push or deployment.

### 2026-12-23 – B11.2 correction – Asynchronous reviewer access

- Replaced the one-hour Vercel window with mandatory fixed REVIEWER_START_UTC (inclusive) and REVIEWER_END_UTC (exclusive) values in canonical UTC format with milliseconds. The duration must be positive and no longer than seven days. The developer's intended end is 2026-12-29T00:00:00.000Z. The README start is an example. No environment values were configured. Invalid settings return 503. Requests outside the window return 403 even with valid authentication.
- Kept one active lookup, the cooldown, login throttling and the rolling minute limit. Vercel now retains all 30 lookup slots across day boundaries for each warm instance. The standalone service retains its rolling daily limit. Independent and replacement instances still have separate counters. The fixed deadline applies to every instance, but there is no shared provider budget. Previously admitted requests may finish.
- The documented WAF rule matches all paths starting with /, explicitly including /api/reviewer with or without a query and the original API paths. Its per-IP, per-region counters cannot guarantee a global quota. No live WAF rule was configured or tested.
- Three focused cases failed against the earlier code. After correction, Node 24.21.0 passed 12/12 reviewer tests and 439/439 in the combined B11.2 suite. Coverage includes delayed access, the exact seven-day maximum, an overrun of one millisecond, invalid bounds, budget retention beyond 24 hours, direct function requests and expiry on warm and cold instances. Await developer review. No deployment, commit or push.

### 2026-12-25 - B11.3 - Strict Sepolia fallback and reviewer root routing

- Developer-reported live failure: PublicNode returned the correct mined transaction and a null receipt. dRPC returned the successful receipt and matching historical record. The production-origin CORS preflight returned HTTP 204.
- PublicNode remains primary. One read-only dRPC retry restarts confirmation or the entire independent recheck, including the latest lookup. Providers never share partial evidence. Pending, failed, missing, invalid and mismatched outcomes stop retries. The initial implementation blocked retries for edited reports. The review correction below supersedes that rule. Both endpoints can lack historical data or fail, leaving verification unavailable.
- Updated source notices and reviewer CSP. Added the previously tested explicit / to /api/reviewer rewrite before the wildcard so the root needs no captured path.
- Node 24.21.0: node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js blockchain/test/deploy.test.js passed 443/443, zero skips. Regression tests cover complete retries, complementary gaps, conflicting evidence, rejection, CSP and rewrite order. The README isolated WSL Hardhat workflow passed 11/11 local contract tests. npm.cmd --prefix frontend run build passed (198 modules). git diff --check passed.
- Next: developer review, then verify hosted routing and browser reads with a saved reference after deployment approval. No live RPC retest, public transactions, commit, push or deployment.

### 2026-12-25 - B11.3 review corrections

- Retry eligibility now depends on original registration evidence alone. Both providers receive only the trusted reference for rechecks. When PublicNode returns a null receipt and dRPC verifies the original registration, an edited report returns Digest mismatch. If both attempts lack evidence, the result remains unavailable.
- Check receipt identity and failure before requesting the transaction. Compare each supplied block identifier against the receipt before treating missing fields as incomplete. A conflicting hash or number stops verification even when another field is absent.
- Five focused tests failed before correction. The combined Node command above passed 447/447 after correction, including the throwing transaction mock, original lookup keys, edited report and block identity cases. The isolated WSL contract suite passed 11/11. Production build passed (198 modules). git diff --check passed.
- Await developer review. Provider responses were mocked. Hosted checks remain pending. No commit, push or deployment.

### 2026-12-25 - B11.3 live acceptance completed

The developer confirmed two results on the preceding reviewer deployment.

- Direct ETH verification returned **Supports**.
- ERC-20 historical precision was verified at 6 decimals.

On production commit `5ce34d7`, the developer manually checked both reports and the dRPC fallback.

- The original report returned **Report integrity verified**. The browser Network panel showed seven successful dRPC requests before that result appeared.
- The tampered report returned **Digest mismatch**.

These hosted observations complete the pending live acceptance checks. They are separate from the earlier automated runs (447 Node tests and 11 isolated contract tests). The automated Sepolia fallback tests used mocked RPC responses.

### 2026-12-25 - B11.4 technical evaluation draft

- Codex prepared [EVALUATION.md](EVALUATION.md) for developer review from the approved plan, README and prior log entries. It distinguishes live retrieval, replay, simulations and manual acceptance across the two reviewer deployments.
- Checked all ten Appendix B rows, table structure, linked Markdown headings and Sepolia identifiers against the recorded evidence. No new application tests, provider calls, transactions or deployments were performed.
- External reviewer feedback remains pending. Record the review separately when available.

### 2026-12-25 - B11.4 technical evaluation approved

- The developer approved the technical evaluation. Added the per-instance hosting limits, absence of a global provider quota guarantee and temporary Zod risk acceptance for controlled local development and Sepolia testing only.
- External reviewer feedback remains pending.

### 2026-12-25 - B12.1 handover review approved

- The developer approved the read-only review. Local startup, deployment history, technical acceptance and temporary hosting needed clearer separation. Repository integration remains a separate decision.

### 2026-12-25 - B12.2 final documentation and handover

- Codex reorganised the [README](README.md#quick-start) around local startup, TX1 and offline checks. The existing Sepolia registry, local Hardhat tests, historical deployment and temporary reviewer hosting have separate instructions. The [technical evaluation](EVALUATION.md) records developer approval. External reviewer feedback remains **Pending**.
- **Offline demonstration check.** Read the three JSON entries in the existing reviewer archive in memory. The app's strict importer accepted both 2,310-byte TX1 files. The original canonical Keccak-256 matched the B10.8 digest. The edited copy differed only in `result.claim.amount` (0.1 to 0.2 ETH) and produced a different digest. This is a separate example from the B08 edit to 5 ETH. The 248-byte reference parsed without duplicate keys and matched all four recorded fields. This was a local comparison against the trusted record, without a new Sepolia lookup.
- **Privacy and sharing.** Checked report structure, strings and identifiers against the application and existing public examples. No credentials, private paths, email addresses or unexpected free text were identified in those JSON files. Public addresses, timestamps and the registry transaction remain linkable. This finding excludes the rest of the archive. Keep the three files outside Git pending confirmation of sharing rights and explicit approval.
- **Licences and services.** The [dated source review](README.md#licences-and-provider-terms) covers 57 frontend and 93 blockchain lockfile entries, including development and platform packages. The 14 installed frontend entries outside the development set matched the locked versions and licence families. Build-specific notices and distribution rights remain open. The Etherscan review relied on indexed official API terms because direct retrieval was unavailable. Confirm rights for shared reports, Alchemy account coverage, dRPC registration requirements and Vercel content settings before further distribution. No general compliance determination was made.
- **Verification.** The [offline Node command](README.md#offline-application-tests-and-build) passed 447/447 with zero skips. The backend returned HTTP 200 and `{"status":"ok"}` on an ephemeral loopback port. No fresh install, Hardhat run, Mainnet lookup, Sepolia request, transaction or deployment was needed. No application, contract, dependency or format changes. Await developer review.

### 2026-12-25 - B12.3 final verification

The developer approved B12.2 and the following B12.3 results. Codex tested a clean, separate clone of `reviewer-deployment` at `3edea50bff940e651743967318c361ee8b16e1bc` with Node.js 24.21.0 and npm 11.19.0. No private environment files or demonstration files were copied.

| Check | Observed result |
|---|---|
| [Quick Start](README.md#quick-start) | Frontend `npm ci` installed 31 packages. The backend needed no package install. The ignored environment file was created from the blank example only. |
| Local startup | Backend health on port 3001 returned HTTP 200 and `{"status":"ok"}`. Vite served HTML and JavaScript on port 5173. An invalid hash through the proxy returned HTTP 400 locally. Both servers were stopped. |
| [Offline Node suite](README.md#offline-application-tests-and-build) | The blank environment file was removed and application credential variables were absent. All 447 tests passed with zero skips. |
| [Isolated WSL procedure](README.md#reproduce-the-local-contract-tests) | The initial Git ownership check blocked the launcher. Running the documented Bash block in WSL required no Git security changes. The locked install added 61 packages. Hardhat 3.25.0 compiled with Solidity 0.8.30 for Prague. All 11 in-memory tests passed with zero skips. All five input files matched the checkout. |
| Production build and Git | Vite transformed 198 modules. Both referenced assets existed. Both working trees were clean and neither lockfile changed. |
| Documentation | All 78 local link targets resolved. The plan contained ten pages including Appendix B. Of 40 external documentation and reference pages checked, 38 opened. Direct access to the [Etherscan API terms](https://etherscan.io/apiterms) and [canonicalize 5.1.0 package page](https://www.npmjs.com/package/canonicalize/v/5.1.0) remained unverified. |

**458/458 automated tests passed.** No functional installation discrepancy was found. The four high-severity findings previously associated with Zod and the esbuild installation warning recurred. The existing risk acceptance remains limited to controlled local development and Sepolia testing. No dependency fixes were applied. Live TX1, Sepolia reads and public transactions were excluded. The [distribution questions](README.md#licences-and-provider-terms) remain open. External reviewer feedback is **Pending**.

### 2026-12-30 - Reviewer access and written feedback

- **Access and testing.** Browser authentication problems prompted temporary password-free access in `c0cee14` through `REVIEWER_PUBLIC_UNTIL_UTC`. The review windows and lookup restrictions remained in force. Authentication was configured to resume automatically at expiry. All 14 targeted reviewer tests passed, including two new tests. This run is separate from the 458 automated tests and ten planned evaluation cases recorded at the verified baseline `67105b8`.
- **Deployment.** The developer deployed the updated reviewer version through the Vercel CLI and confirmed password-free access.
- **Authentication after expiry.** On 30 December 2026 at 12:49 UTC, an unauthenticated `HEAD` request to the production reviewer deployment returned `HTTP 401 Unauthorized` with `WWW-Authenticate: Basic realm="EvidenceCheck reviewer"`. This confirms that authentication had resumed for the tested request after the configured password-free period expired.
- **Feedback.** The developer subsequently received a favourable [written assessment](EVALUATION.md#external-reviewer-feedback) highlighting investigation report review and analyst handover. The reviewer reported six matching checks for a personal 1,000 USDT test and discussed verdicts, the limits of fund continuity inferences and the I03 digest comparison. The personal test was not independently reproduced. The feedback does not establish formal completion of every Appendix B criterion.
- **Next steps.** The developer completed the documentation review. Suggestions for clearer verdicts, supporting data and independent provider comparisons remain future work. The original review and private demonstration files remain outside the repository.
