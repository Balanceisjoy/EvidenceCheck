# EvidenceCheck

## Project overview

EvidenceCheck is a blockchain development degree project. The local web application checks direct ETH and ERC-20 transfers and two-step ETH sequences against public Ethereum Mainnet data.

## Purpose

The project aims to make claim verification reproducible. A reviewer will be able to export a JSON report containing the claim, transaction references, observed facts, reasoning and limitations. Users will be able to register the report's digest on Sepolia and later re-import the report to check its integrity against that registration.

## Target audience

The project is intended for investigators, blockchain analysts and digital evidence reviewers who need to check and explain transfer claims. Students can use it to learn which conclusions transaction records support.

## Supported claim types

- **Direct ETH or ERC-20 transfer.** One manually supplied transaction hash. The checks cover the sender, recipient, asset, exact amount, successful execution and UTC time window. ERC-20 verification uses a single event from the specified token contract.
- **Two-step ETH transfer.** Two distinct manually supplied transaction hashes. The checks cover two successful transfers (A → B and B → C), the shared address, each amount, the UTC time window and transaction order.

## Verification outcomes

- **Supports.** The required facts match the referenced claim.
- **Contradicts.** Reliable evidence shows a mismatch in the referenced transaction or sequence.
- **Insufficient evidence.** Required data are missing, unavailable or too ambiguous to establish the claim.

## Project scope and limitations

Verification will use public Ethereum Mainnet data and user-supplied transaction hashes. Automatic discovery, internal ETH transfers, longer paths, fund tracing, address ownership, identity attribution and external evidence collection are outside scope. A supported sequence establishes two transfers in order. Continuity of the same funds requires separate evidence.

Sepolia report registration and integrity verification are mandatory project features. Users will choose whether to register each report. Reports will stay local, and each registration will record the digest, wallet address and block timestamp. A matching digest will confirm the report's integrity against its registration. The accuracy of the report and the submitter's identity require separate evidence. The application is planned to run without user accounts or a database.

## Planned technology stack

| Area                 | Planned technologies                                                       |
| -------------------- | -------------------------------------------------------------------------- |
| Web interface        | React and JavaScript                                                       |
| Mainnet evidence     | Node.js and Etherscan API V2 with optional archive RPC for token precision |
| Report hashing       | RFC 8785 canonical JSON, UTF-8 and Keccak-256 using Ethers.js              |
| Registry and testing | Solidity and Hardhat                                                       |
| Testnet registration | MetaMask and Ethereum Sepolia                                              |
| Version control      | GitHub                                                                     |

## Run the frontend locally

The frontend was tested with Node.js 24.21.0 and npm 11.19.0. From the repository root, install the locked dependencies and start the Vite development server.

```sh
cd frontend
npm ci
npm run dev
```

Open the local URL printed by Vite (usually http://localhost:5173/). The form defaults to a direct ETH transfer. Press Ctrl+C in the terminal to stop the server.

To check the production build, run `npm run build` from `frontend/`. Vite writes the output to `frontend/dist/`.

## Validate claim inputs (B03)

Select the transfer type and fill in all visible fields. **Verify transfer** and **Verify sequence** validate the inputs locally before requesting data.

| Selection     | Required transfer details                                                                             |
| ------------- | ----------------------------------------------------------------------------------------------------- |
| Direct ETH    | Sender, recipient, transaction hash and ETH amount                                                    |
| Direct ERC-20 | Sender, recipient, token contract address, transaction hash and token amount                          |
| Two-step ETH  | Sender A, shared address B, recipient C, distinct hashes and separate ETH amounts for A → B and B → C |

Use `0x` followed by 40 hexadecimal characters for addresses and 64 for hashes. Address validation checks format only. Hash comparison ignores letter case. A and C may be the same.

Enter positive amounts as decimal text with a point when needed. No rounding or floating-point conversion occurs. ETH accepts up to 18 decimal places. Once historical token precision is known, excess nonzero digits produce an amount error. Extra trailing zeros are allowed for tokens.

Enter both times directly in UTC, to the second. The start is included and the end is excluded. Both transfers use the same window. For TX1 in Appendix B use 10 June 2026 00:00 through 11 June 2026 00:00 UTC. To try the T10 validation cases, shorten the hash or reverse the dates and submit again.

Run `node --test --test-isolation=none test/validation.test.js` from `frontend/` to repeat the offline validation tests.

## Run the backend locally

The local server uses the built-in Node.js HTTP module. The health check requires no package installation or API key. From the repository root, run these commands in a separate terminal.

```sh
cd backend
npm start
```

Open [the health endpoint](http://127.0.0.1:3001/health) in a browser. The server listens only on this computer. Press Ctrl+C in the server terminal to stop it.

With Node.js 24.21.0 and npm 11.19.0, `GET /health` returned HTTP 200 with `Content-Type: application/json` and the following body.

```json
{ "status": "ok" }
```

This check confirms that the local server responds. It makes no blockchain requests.

## Look up TX1 from the backend

The standalone `getTransactionByHash(hash)` function in `backend/src/etherscan.js` uses Node.js fetch and [Etherscan API V2](https://docs.etherscan.io/api-reference/endpoint/ethgettransactionbyhash) on Ethereum Mainnet. No local server is needed.

From the repository root in PowerShell, create the local file once.

```powershell
cd backend
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
git check-ignore .env
```

Confirm that Git prints `.env`. Open `backend/.env` locally and paste your Etherscan API key after `ETHERSCAN_API_KEY=`. Keep the example blank. Never put the key in frontend code, a Vite variable, shell history or Git. Avoid logging the request URL because it includes the key. If the project folder syncs to cloud storage, prefer injecting the variable directly into the backend process from a secret manager and omit `--env-file=.env`.

Run this command from `backend/` with Node.js 24.21.0. Node loads the file for this process only.

```sh
node --env-file=.env --input-type=module -e "import { getTransactionByHash } from './src/etherscan.js'; const tx = await getTransactionByHash('0xb34bbd6f3b174394e2e3aee3e441270da85482a38c82ba6ed4f69364fa649c11'); console.log(tx?.hash ?? 'Transaction unavailable')"
```

Expect the TX1 hash from Appendix B. The function returns the raw transaction with a matching hash, including pending transactions, or `null` for an explicit null result. Missing credentials, request failures, HTTP errors, API errors and missing or mismatched hashes raise errors. A matching hash alone does not establish successful execution.

## Retrieve the receipt and block time

From `backend/`, run the offline tests with Node.js 24.21.0. They replace fetch with simulated responses and use a dummy key.

```sh
node --test --test-isolation=none test/etherscan.test.js
```

For a live comparison with Appendix B, use the same backend environment as above. The combined lookup makes three requests for a mined transaction.

```sh
node --env-file=.env --input-type=module -e "import { getTransactionData } from './src/etherscan.js'; const data = await getTransactionData('0xb34bbd6f3b174394e2e3aee3e441270da85482a38c82ba6ed4f69364fa649c11'); if (data) console.log(data.transaction.blockNumber, data.receipt.status, data.timestamp); else console.log('Pending or unavailable')"
```

Expected output for TX1 is `0x181d6ab 0x1 2026-06-10T10:01:23.000Z`.

- `getTransactionReceipt(hash)` checks the transaction hash and returns the raw receipt. Both success (`0x1`) and failed execution (`0x0`) are valid statuses. A null receipt or null block number returns `null`. A missing receipt alone cannot establish whether a transaction is pending.
- `getBlockTimestamp(blockNumber)` accepts the hexadecimal block number from the transaction or receipt. It checks the returned block number and converts Unix seconds to ISO 8601 UTC. A null input skips the request. A null block result also returns `null`.
- Both functions reject mismatched identifiers, malformed required fields and provider errors. Neither retries automatically.

## B02 consistency checks

Use `getTransactionData(hash)` for linked results. It returns `{ transaction, receipt, timestamp }` only after checking the requested transaction hash, the block number and hash across all three responses, and the transaction index against both the receipt and the block's ordered hash list. Standalone lookups cannot perform these cross-checks.

All requests specify `chainid=1`. A mined [transaction](https://docs.etherscan.io/api-reference/endpoint/ethgettransactionbyhash) must report Mainnet in `chainId`. Older records without this field cannot pass. The documented [receipt](https://docs.etherscan.io/api-reference/endpoint/ethgettransactionreceipt) and [block](https://docs.etherscan.io/api-reference/endpoint/ethgetblockbynumber) responses do not guarantee a chain ID. If present, it must also identify Mainnet. Matching identifiers link these records within Etherscan. This does not independently verify the provider or establish finality.

An explicit null result or pending transaction returns `null`. Missing required identifiers, inconsistent responses, rate limits and provider failures raise errors. None of these conditions disproves a claim. A valid failed execution remains available as receipt status `0x0`.

## Verify direct ETH in the browser (B04)

Configure the backend key as described above before starting or restarting `npm start` in `backend/`. Run `npm run dev` in `frontend/` in a second terminal. Open the Vite URL. The development proxy forwards `GET /api/transactions/:hash` to 127.0.0.1:3001. Only the hash leaves the form. A static production build needs equivalent routing to the backend.

Select **Direct transfer** and **ETH**, then enter TX1 from Appendix B.

| Field            | Value                                                                |
| ---------------- | -------------------------------------------------------------------- |
| Sender           | `0x4e5bc1CD2C421ECfef65395b3237F90A97178c55`                         |
| Recipient        | `0xd97107064B8c7520aaE6c6e6CA75bb2aa73B670D`                         |
| Transaction hash | `0xb34bbd6f3b174394e2e3aee3e441270da85482a38c82ba6ed4f69364fa649c11` |
| Amount           | `0.1`                                                                |
| UTC window       | 2026-06-10 00:00:00 to 2026-06-11 00:00:00                           |

Choose **Verify transfer**. Expect a loading message followed by **Supports** and five matches. The verifier compares the top-level sender, recipient, exact value in wei, successful receipt status and UTC block time. It excludes internal transfers. Confirmed contract creation contradicts a claimed direct recipient.

Repeat with one change at a time, restoring TX1 between attempts. Expect **Contradicts** for 5 ETH (amount), the sender copied into the recipient field (recipient), or a UTC window from 11 to 12 June at midnight (time window).

Editing any field clears feedback and cancels the browser request. Try editing while a lookup is pending and check that no old result appears. Invalid input should produce no lookup. Pending or unavailable data (HTTP 404) and unusable evidence yield **Insufficient evidence**. Technical failures such as HTTP 502 show a retry message without a verdict. Stop the backend to test connection failure.

## Optional historical ERC-20 precision (B05 backend)

Etherscan remains the primary source for Mainnet transactions, receipts, logs and block times. The developer-approved extension adds a second provider only to establish historical token precision. School approval of this deviation is pending.

1. Obtain an Ethereum Mainnet HTTPS endpoint from an archive provider such as Alchemy. It must support historical `eth_call` with [EIP-1898](https://eips.ethereum.org/EIPS/eip-1898) block hashes and `requireCanonical: true`.
2. Set `ETHEREUM_ARCHIVE_RPC_URL` in the backend process or add it to the existing ignored `backend/.env` file alongside the Etherscan key. Use the complete endpoint URL. Treat it as a secret. Keep it out of source control, browser configuration, shell history, screenshots and synced folders.
3. Restart the backend with `npm start` from `backend/`. For a live TX2 check, open [the local TX2 evidence endpoint](http://127.0.0.1:3001/api/transactions/0x7cf858b6350d6b9eae281dfb84da0f880f3671b4af36d06b4887055530dd67d5?contract=0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48). This returns evidence for the verifier. Inspect `token.parentDecimals`, `token.blockDecimals`, both block references and `token.verified`. Appendix B suggests 6 at both boundaries. This expectation is not used by the backend.

The backend checks chain ID 1, the block number and hash and the transaction's position against Etherscan. It calls `decimals()` at the canonical parent and referenced block hashes. Only equal ABI uint8 results qualify. Missing configuration, unavailable historical state or different values leave precision unverified. There is no latest-state fallback. Transport and authentication failures return a generic HTTP 502.

Matching block-end states cannot rule out changes that occurred and reversed inside the block. The check relies on the RPC provider honoring both hash selectors. It does not replay the transaction or establish finality.

## Verify direct ERC-20 in the browser (B05)

Start the configured backend and Vite as described under B04. Select **Direct transfer** and **ERC-20**. Only the transaction hash and token contract address are sent for lookup. Use Appendix B TX2 for T02.

| Field                  | Value                                                              |
| ---------------------- | ------------------------------------------------------------------ |
| Token contract address | 0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48                         |
| Sender                 | 0x68d56baEC4934775797599d435b5C2548D10C711                         |
| Recipient              | 0xFa7C7Aac05b98bbbF552e0086e63378Fe603ED0D                         |
| Transaction hash       | 0x7cf858b6350d6b9eae281dfb84da0f880f3671b4af36d06b4887055530dd67d5 |
| Amount in tokens       | 100                                                                |
| UTC window             | 2026-07-13 00:00:00 to 2026-07-14 00:00:00                         |

Choose **Verify transfer**. Expect **Supports** with six matches, Alchemy as the configured source, six decimals at blocks 25523469 and 25523470 and the block-state limitation. Restore TX2 before each variation.

### B05 manual browser results

The project developer confirmed all 12 browser tests and both configuration checks on 19 December 2026.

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
| M12 | Select two-step ETH | At B05 only input validation was available. B06 adds sequence verification | Pass |
| Archive RPC unavailable | Restart without archive configuration and verify TX2 | Insufficient evidence, historical precision unavailable | Pass |
| Configuration restored | Restore the normal backend configuration and repeat TX2 | Supports again | Pass |

## Verify a two-step ETH sequence (B06)

### Manual browser checks

1. Start `npm start` in `backend/` with the Etherscan key configured. Run `npm run dev` in `frontend/` in a second terminal and open the Vite URL. Archive RPC is unnecessary for ETH.
2. Select **Two-step ETH transfer**. Confirm that the fund continuity limitation appears before submission. Enter these Appendix B values for T06 and T08. Use the same values for each variation unless specified.

| Field | T06 and T08 input |
| --- | --- |
| Sender (A) | `0x4e5bc1CD2C421ECfef65395b3237F90A97178c55` |
| Intermediate address (B) | `0xd97107064B8c7520aaE6c6e6CA75bb2aa73B670D` |
| Recipient (C) | `0x4e58c1183b91df3708FB5861ff3531dc128E6e11` |
| First hash (TX1) | `0xb34bbd6f3b174394e2e3aee3e441270da85482a38c82ba6ed4f69364fa649c11` |
| First amount in ETH | `0.1` |
| Second hash (TX3) | `0x3a09aada75133fccf8e5f2ec6419cab98d0aba9edbee6ea0f90e2b179ebe7703` |
| Second amount in ETH | `260` |
| Start UTC, inclusive | `2026-06-10 00:00:00` |
| End UTC, exclusive | `2026-07-02 00:00:00` |

3. **T06** — Choose **Verify sequence**. Expect a disabled button and loading message during both lookups. Expect **Supports** with five matches per transfer and matches for **First recipient = second sender** and **Transaction order**.
4. **T08** — In the same result, check the separate **Fund continuity** section. Expect **Insufficient evidence** and an explanation that order cannot establish that the same funds continued onward. Check this limitation for every sequence outcome.
5. **T07** — Keep the UTC interval. Use TX3 first with 260 ETH and TX1 second with 0.1 ETH. Set A and C to `0xd97107064B8c7520aaE6c6e6CA75bb2aa73B670D` and B to `0x4e58c1183b91df3708FB5861ff3531dc128E6e11`. Expect **Contradicts**. The second sender, intermediate address link and order should mismatch.
6. Restore T06 before each test. Change only the first amount to `0.100000000000000001`, then only the second to `261`. Each should contradict just the affected amount. Set the end to `2026-07-01 04:25:59` UTC to exclude TX3.
7. Copy TX1 into both hash fields, then separately reverse the dates. Each should show a local field error without a lookup.
8. Replace TX3 with `0x0000000000000000000000000000000000000000000000000000000000000000`. If the provider returns no transaction, expect **Insufficient evidence** with unavailable second-leg and sequence checks. A provider failure should instead display a technical error.
9. Edit a field after a result, then during a new lookup. Switch to direct mode during retrieval. Confirm old results disappear, late responses stay hidden and the button recovers. Stop the backend and submit valid inputs to check the technical error without a verdict. Restart it.
10. Repeat the direct TX1 and TX2 browser tests above. Expect five and six matches respectively with the required providers configured.

Only the two hashes are sent for sequential lookup. A 1.1-second pause limits bursts within one sequence. Leave time between submissions because concurrent requests can still hit provider limits. Block height and transaction index establish order. The application cannot determine the origin of funds.

### B06 manual browser results

The developer confirmed all 16 tests on 19 December 2026. After this review, the sequence check was renamed **First recipient = second sender**. It compares the two observed addresses. The form still calls the claimed address **Intermediate address (B)**. In M06 the observed addresses still match each other even though both differ from the entered B.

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

## Review the verification results (B07)

Compare **Claimed** and **Observed** below each check. Unavailable means the verifier could not establish the observation. Expand **Exact wei** or **Exact base units** to inspect amounts without rounding. **Transaction references** shows the submitted hash and available block details. Use **Copy** beside a full address or hash, or select the text manually.

The sequence check **First recipient = second sender** compares the observed addresses. Its claimed condition is **First recipient equals second sender**. Each transfer separately checks the submitted B address. The sequence can contradict the claim even when the observed link matches.

**Evidence limitations** explains that only the submitted transaction references are assessed. EvidenceCheck does not search for other transactions. A mismatch applies to the submitted evidence and does not rule out a different transaction.

### B07 manual browser tests

Start `npm start` in backend/ and `npm run dev` in frontend/ in separate terminals. Open the Vite URL. Use the exact hashes, addresses, amounts and UTC dates in the [TX1](#verify-direct-eth-in-the-browser-b04), [TX2](#verify-direct-erc-20-in-the-browser-b05) and [TX1 then TX3](#verify-a-two-step-eth-sequence-b06) tables above. Restore the relevant baseline before each test. Allow time between lookups to avoid rate limits.

1. **T01** — Submit TX1 as direct ETH. Expect Supports and five matches. Expand Exact wei for 0.1 ETH and check 100000000000000000. Expand Transaction references and check block 25286315 and index 97.
2. **T02** — Submit TX2 as ERC-20. Expect Supports and six matches. Check 100 tokens, 100000000 base units, contract, parties, log index 791, archive source, six decimals at blocks 25523469 and 25523470, both hashes and the block-end limitation.
3. **T03** — Submit TX1 with 5 ETH. Expect Contradicts and an amount reason. Compare 5 claimed with 0.1 observed. Repeat with 0.100000000000000001 to inspect a one-wei difference.
4. **T04** — Use TX1's sender as recipient. Check both full addresses and the mismatch. Also change the amount to 5 ETH and confirm both reasons remain visible.
5. **T05** — Move TX1 to 11 June 2026 00:00 through 12 June 00:00 UTC. Check the time mismatch against 10 June 10:01:23 UTC and confirm the inclusive start and exclusive end labels.
6. **T06** — Verify TX1 then TX3. Expect Supports, five matches per transfer and two sequence matches. Compare block 25286315 index 97 with block 25435264 index 196.
7. **T07** — Follow the reversed inputs in step 5 of B06. Expect Contradicts. Check the second sender reason and the two sequence reasons for the broken link and reversed order.
8. **T08** — Return to T06. Confirm that Fund continuity shows Insufficient evidence separately from the supported sequence and explains why order alone is insufficient.
9. **Incorrect B** — Replace only B in T06 with A. Expect Contradicts. The first recipient and second sender individually mismatch the claimed B. The observed link still matches. Check that the claimed link states the equality condition.
10. **T09** — Replace TX1's hash with `0x0000000000000000000000000000000000000000000000000000000000000000`. For HTTP 404 expect Insufficient evidence, unavailable observations and no verified block reference. A technical error does not confirm this test.
11. **T10** — Shorten a hash, then separately reverse the dates. Expect local validation without a lookup. For TX2 try 100.0000001 tokens and check for a field error after precision retrieval.
12. **Unavailable precision** — Temporarily run the backend without archive configuration and repeat TX2. Check that 100 claimed tokens remain visible without invented base units or a verified token amount. Restore the configuration and repeat T02.
13. **Interaction** — Edit a field after verification and during loading. Switch modes during a sequence lookup. Confirm that stale results disappear and the button recovers. Stop the backend and submit a valid claim to check the technical error without a verdict. Restart it.
14. **Readability and copying** — At desktop and narrow mobile widths inspect long values. Copy an address and a transaction hash into a local text editor and compare every character. Check that copying does not resubmit the form. If clipboard access is blocked, try manual selection.

### B07 manual results

The developer confirmed all 14 browser tests passed on 20 December 2026, including the additional one-wei comparison and Archive RPC restoration.

| Step | Result | Confirmed behaviour |
| --- | --- | --- |
| 1 · T01 | Pass | TX1 returned Supports with five matches, exact wei and the expected block and index. |
| 2 · T02 | Pass | TX2 returned Supports with six matches, 100 tokens (100000000 base units), log index 791, archive source, both block references, six decimals at both boundaries and the precision limitation. |
| 3 · T03 | Pass | 5 ETH contradicted 0.1 ETH. The additional claim of 0.100000000000000001 ETH also returned Contradicts. The exact values differed by one wei. |
| 4 · T04 | Pass | The incorrect recipient contradicted TX1. Adding a wrong amount displayed both reasons. |
| 5 · T05 | Pass | The UTC window excluded TX1. The time mismatch and inclusive start and exclusive end were visible. |
| 6 · T06 | Pass | TX1 then TX3 returned Supports with all twelve checks matching and both positions visible. |
| 7 · T07 | Pass | Reversing the sequence returned Contradicts for the second sender, address link and order. |
| 8 · T08 | Pass | Fund continuity remained Insufficient evidence alongside the supported sequence. |
| 9 · Incorrect B | Pass | Both individual address checks contradicted B while the observed address link matched. |
| 10 · T09 | Pass | A missing transaction returned Insufficient evidence with unavailable observations and no verified block reference. |
| 11 · T10 | Pass | An invalid hash, reversed dates and excess token precision produced validation errors. |
| 12 · Archive RPC | Pass | Without archive access, TX2 returned Insufficient evidence and retained the claim without inferred base units. After restoration, T02 returned Supports again. |
| 13 · Interaction | Pass | Edits and mode changes cleared stale results and cancelled pending work. A stopped backend produced a technical error without a verdict. |
| 14 · Readability | Pass | Full addresses and hashes remained readable on desktop and mobile and copied accurately without resubmission. |

After these checks, the result view gained the common reference limitation and full-width address rows. To repeat the layout check, resize the browser through intermediate widths, confirm the Copy button can move below the value and compare the pasted address with the original. These presentation changes have automated coverage for the rendered text and identifiers only.

## Current development status

**B02 – Etherscan API integration is technically complete** within the API limitations above. All 21 offline tests passed. On 16 December 2026, live TX1 requests confirmed the hash, sender, recipient, value (0.1 ETH), block number (25,286,315), successful execution and block time (10 June 2026 at 10:01:23 UTC) from Appendix B of the [approved project plan](EvidenceCheck-Project-Plan.pdf). See the [development log](DEVLOG.md) for test results and limitations.

**B03 – Input and validation is complete.** All 10 automated validation tests, the production build and the developer's six manual browser checks passed.

**B04 – Direct ETH verification is complete.** All 82 automated tests and the frontend build passed. The developer confirmed that all manual browser checks passed, including T01, T03–T05, T09, T10, technical errors, transfer type restrictions and stale results. See the [development log](DEVLOG.md) for results, limitations and Codex contributions.

**B05 – Direct ERC-20 verification is technically complete.** The live TX2 integration, manual browser checks, 189 automated tests and production build passed. School approval of Alchemy as the additional archive provider remains pending.

**B06 – Two-step ETH verification is technically complete.** All 16 manual browser checks passed. Live integration returned Supports for T06, Contradicts for T07 and Insufficient evidence for T08 fund continuity. All 260 automated tests, including the updated label rendering test, and the production build passed after the wording change. See the [development log](DEVLOG.md) for limitations and AI contributions.

**B07 – Classification and reasoning is technically complete.** The developer confirmed [all 14 manual browser tests](#b07-manual-results). All 345 automated tests and the production build passed after the presentation changes. Live integration covered T01, T02 and T06–T08. T03–T05 reused the live TX1 response. The automated integration check for T09 used a simulated HTTP 404. Codex assisted with implementation, automated checks, live integration and documentation. School approval of Alchemy remains pending.
