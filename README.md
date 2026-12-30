# EvidenceCheck

## Project overview

EvidenceCheck is a blockchain development degree project. The local web application checks direct ETH and ERC-20 transfers and two-step ETH sequences against public Ethereum Mainnet data.

## Quick Start

Use the local app for the handover. The [technical evaluation](EVALUATION.md) is approved. The developer received [written external feedback](EVALUATION.md#external-reviewer-feedback) on 30 December 2026. The [project plan](EvidenceCheck-Project-Plan.pdf#page=9) contains the public test inputs.

**Prerequisites.** Start in the repository root with Node.js 24.21.0, npm 11.19.0 (tested versions), a modern browser and two terminals. Installation downloads packages. Mainnet verification requires internet access. You can import and compare a saved report locally without a wallet, provider key, database, hosting account or Hardhat.

### 1. Configure the local backend

Set the variables directly in the backend process environment or copy [backend/.env.example](backend/.env.example) to `backend/.env` once. For a Git checkout, run these PowerShell commands from the repository root.

```powershell
if (-not (Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
git check-ignore backend/.env
```

Confirm Git prints `backend/.env`. For file-based setup, enter your values after the corresponding equals signs in the ignored file. Leave the example values blank and credentials out of browser variables, shared folders, shell history and Git. Restart the backend after changes.

| Variable | When needed |
|---|---|
| `ETHERSCAN_API_KEY` | Mainnet transaction, receipt and block lookups, including the first example. |
| `ETHEREUM_ARCHIVE_RPC_URL` | Alchemy Mainnet HTTPS endpoint for [historical ERC-20 precision](#optional-historical-erc-20-precision-b05-backend). Without it, T02 cannot confirm the amount. |

### 2. Start the app

Terminal 1 runs the backend using Node's built-in modules. No backend install is needed.

```sh
npm --prefix backend start
```

Open [the health check](http://127.0.0.1:3001/health). Expect HTTP 200 and `{"status":"ok"}`. This checks the server only. It does not validate provider access.

Terminal 2 installs the locked frontend dependencies and starts Vite.

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

Open the URL Vite prints (usually http://localhost:5173/). Vite proxies `/api/` to the backend on port 3001. Stop both processes with Ctrl+C.

### 3. Check TX1 on Mainnet

Choose **Direct transfer** and **ETH**. Use these Appendix B values.

| Field            | Value                                                                |
| ---------------- | -------------------------------------------------------------------- |
| Sender           | `0x4e5bc1CD2C421ECfef65395b3237F90A97178c55`                         |
| Recipient        | `0xd97107064B8c7520aaE6c6e6CA75bb2aa73B670D`                         |
| Transaction hash | `0xb34bbd6f3b174394e2e3aee3e441270da85482a38c82ba6ed4f69364fa649c11` |
| Amount           | `0.1`                                                                |
| UTC window       | 2026-06-10 00:00:00 to 2026-06-11 00:00:00                           |

Select **Verify transfer**. Expect **Supports** with five matches. The lookup uses live Etherscan requests. No transaction is sent. See [TX1 variations](#verify-direct-eth-in-the-browser-b04), [TX2](#verify-direct-erc-20-in-the-browser-b05) and [the two-step example](#verify-a-two-step-eth-sequence-b06).

### Handover guide

- [Local JSON reports](#local-report-workflow-b08) and [existing Sepolia registry](#use-the-existing-sepolia-registry)
- [Test commands](#test-commands) and [local contract tests](#local-contract-registry-b09)
- [Historical deployment](#historical-contract-deployment) and [temporary reviewer hosting](#temporary-reviewer-hosting)
- [Licences and provider terms](#licences-and-provider-terms) and [development history](DEVLOG.md)

## AI-assisted development

Codex assisted with implementation, test design, automated checks, provider diagnostics and documentation. The developer reviewed changes, made scope and risk decisions, performed manual browser and wallet checks and deployed the registry. The developer remains responsible for understanding and explaining the work. [DEVLOG.md](DEVLOG.md) distinguishes these contributions from external evaluation.

## Purpose

Reviewers can export a verification report, inspect it locally and compare its digest with a separately saved digest. They can also register the digest directly on Sepolia, copy a separate registration reference and recheck a saved report without connecting a wallet.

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

Verification uses public Ethereum Mainnet data and user-supplied transaction hashes. Automatic discovery, internal ETH transfers, longer paths, fund tracing, address ownership, identity attribution and external evidence collection are outside scope. A supported sequence establishes two transfers in order. Continuity of the same funds requires separate evidence.

Users choose whether to register each report on Sepolia. Reports stay local. The registry records the digest, submitting wallet and block timestamp. A matching digest confirms integrity relative to a trusted registration. The accuracy of the report and the submitter's identity require separate evidence. The application runs without user accounts or a database.

## Technology stack

| Area                 | Technologies                                                       |
| -------------------- | -------------------------------------------------------------------------- |
| Web interface        | React and JavaScript                                                       |
| Mainnet evidence     | Node.js and Etherscan API V2 with optional archive RPC for token precision |
| Report hashing       | RFC 8785 canonical JSON, UTF-8 and Keccak-256 using Ethers.js              |
| Registry and testing | Solidity and Hardhat                                                       |
| Testnet registration | MetaMask and Ethereum Sepolia                                              |
| Version control      | GitHub                                                                     |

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

## Look up TX1 from the backend

The standalone `getTransactionByHash(hash)` function in `backend/src/etherscan.js` uses Node.js fetch and [Etherscan API V2](https://docs.etherscan.io/api-reference/endpoint/ethgettransactionbyhash) on Ethereum Mainnet. No local server is needed.

Use the [Quick Start configuration](#quick-start). Run this optional live request from `backend/` with Node.js 24.21.0. Omit `--env-file=.env` when injecting the key directly into the process. Avoid logging the provider URL because it includes the key.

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

**School approval received on 22 December 2026.** The developer confirmed approval to use Alchemy as a supplementary Ethereum Mainnet archive provider for historical ERC-20 precision. Etherscan remains the primary source for transactions, receipts, logs and block times. Use public blockchain data only, keep credentials on the backend and stay within the confirmed free allowance. No paid services or additional verification scope are authorized.

1. Use the approved Alchemy Ethereum Mainnet HTTPS endpoint. It must support historical `eth_call` with [EIP-1898](https://eips.ethereum.org/EIPS/eip-1898) block hashes and `requireCanonical: true`.
2. Set `ETHEREUM_ARCHIVE_RPC_URL` in the backend process or add it to the existing ignored `backend/.env` file alongside the Etherscan key. Use the complete endpoint URL. Treat it as a secret. Keep it out of source control, browser configuration, shell history, screenshots and synced folders.
3. Restart the backend with `npm start` from `backend/`. For a live TX2 check, open [the local TX2 evidence endpoint](http://127.0.0.1:3001/api/transactions/0x7cf858b6350d6b9eae281dfb84da0f880f3671b4af36d06b4887055530dd67d5?contract=0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48). This returns evidence for the verifier. Inspect `token.parentDecimals`, `token.blockDecimals`, both block references and `token.verified`. Appendix B suggests 6 at both boundaries. This expectation is not used by the backend.

The backend checks chain ID 1, the block number and hash and the transaction's position against Etherscan. It calls `decimals()` at the canonical parent and referenced block hashes. Only equal ABI uint8 results qualify. Missing configuration, unavailable historical state or different values leave precision unverified. There is no latest-state fallback.

If Alchemy cannot establish historical precision, including a timeout, authorization error or rate limit, the backend retains the Etherscan evidence and returns unverified precision with null decimals. The verifier reports **Insufficient evidence** and leaves the amount comparison unresolved. Etherscan technical failures still return HTTP 502 without a verdict. A failed transfer receipt remains a separate execution finding.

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

## Local report workflow (B08)

After verification, select **Copy digest** and keep the full value in a trusted location separate from the file. Select **Export JSON report** to download a readable UTF-8 JSON file. All three outcomes are exportable. The app creates one file and timestamp per completed verification. Editing the claim or starting another lookup clears the export controls.

Under **Import JSON report**, choose a local file, expand **Full imported JSON** and enter the reference digest. Import and comparison need no backend once the page is loaded. They neither upload the file nor repeat verification. The displayed outcome describes what the file says.

**Integrity requires a trusted comparison digest.** Anyone who edits a file can calculate a replacement digest. A match establishes agreement with the supplied reference only. It cannot prove factual accuracy, authorship, ownership or when verification actually happened. A mismatch indicates different canonical content or a different reference. A calculated digest alone means no comparison has been made.

### Version 1 schema

| Field | Meaning |
|---|---|
| `schemaVersion` | Integer 1. Unknown versions and unknown fields, including nested fields, are rejected. |
| `verifiedAt` | UTC time recorded at completion, ending in Z. A new verification may produce the same findings with a different timestamp and digest. |
| `chain` | Target network, Ethereum Mainnet, with numeric `chainId` 1. |
| `sources` | Distinct public labels for linked transaction references and named verified precision sources. Can be empty. |
| `result` | Complete submitted `claim`, `outcome`, `checks`, `observations`, `reasons`, optional `reason` and `limitations`. Unknown checks or observations can be null. |

Direct results include `reference` (transaction and block identifiers, timestamp, receipt status and source, or null) and `decimals`. ERC-20 adds nullable `precision` and an optional selected Transfer `event`. Unverified precision retains available explanations without inventing decimals. Verified parent and block decimals must agree. Two-step ETH keeps both direct results in `first` and `second`, sequence observations and a separate `fundContinuity` assessment. Transfer order cannot establish continuity of funds.

### Digest and import rules

1. Validate the entire versioned report and canonicalise it using [RFC 8785](https://www.rfc-editor.org/rfc/rfc8785.html) and `canonicalize@5.1.0`. Object key order and formatting whitespace do not affect the digest. Array order and string contents, including Unicode spelling, do.
2. Encode the canonical text with `toUtf8Bytes` and compute `keccak256` using `ethers@6.18.0`. The digest is 32 bytes, displayed as 0x and 64 hexadecimal digits. It stays outside the JSON. The filename is excluded. Comparison accepts either hex case and rejects surrounding spaces.
3. Import accepts up to 1 MiB (1,048,576 bytes) and 32 nested objects or arrays including the root. Use strict UTF-8 JSON without a BOM, comments or trailing commas. Before JSON.parse, `jsonc-parser@3.3.1` checks decoded keys in each object for duplicates, including escaped equivalents. Malformed JSON, invalid Unicode and invalid report structures are rejected.
4. Keep claim amounts as positive decimal strings and base units as digit strings, including very large values. ETH allows up to 18 fractional digits. Changing "0.1" to "0.10" changes the digest. Numeric metadata uses plain integer tokens. For example, use 1 for the version. Spellings such as 1.0, 1e0 and -0 are rejected to prevent silent numeric conversion. Keep hexadecimal identifiers as strings.

New reports include the submitted-reference limitation in `result.limitations` and in both legs of a sequence. This changes the digest compared with otherwise identical older reports. Import preserves earlier version 1 reports without adding the notice. The live export sizes below predate this change.

### B08 verification results

See [test commands](#test-commands) for the current offline suite and optional live script.

On 2026-12-20 the 383 existing tests passed. The B08 suite passed 384/384 including a large-amount round trip and a limitation-only edit. The Vite production build passed. Codex ran these checks and the following live integration using the Appendix B inputs. Each row matched its expected outcome.

| Case | Evidence and observed result | Export size |
|---|---|---:|
| T01 | Live TX1, 0.1 ETH, Supports | 2,191 bytes |
| T02 | Live TX2, 100 USDC, Supports. Alchemy verified six decimals and the event contained 100000000 base units. | 3,798 bytes |
| T06 / T08 | Reused live TX1 and fetched TX3. Sequence Supports, fund continuity Insufficient evidence. | 6,310 bytes |
| T03 | Reused TX1 with a 5 ETH claim, Contradicts | 2,218 bytes |

All four local File objects retained the original result and digest after import and reformatting. Changing the claimed amount produced a mismatch. Scans found no configured Etherscan key, archive URL or archive key in these exports. Repeating T01 with the same evidence produced identical findings and a new timestamp and digest. T09 missing evidence was tested offline.

### B08 manual browser tests

The developer reported all 11 checks passed on 2026-12-21. To reproduce them, start the backend and frontend and use the [B07 test inputs](#review-the-verification-results-b07). Keep originals and edit separate UTF-8 copies. M02–M06 need no new lookups. For M05A–M05C, check that no previous report or match remains visible.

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

The automated checks also cover ERC-20 precision, both sequence legs and the separate fund continuity limitation. See [DEVLOG.md](DEVLOG.md) for the R01–R24 results and review scope.

## Use the existing Sepolia registry

For a read-only demonstration, use the saved original file and its separate trusted reference. Neither the file nor the edited copy is bundled in this repository. The [B10.8 reference](#b108--final-acceptance-review-23-december-2026) is included below. A fresh verification changes `verifiedAt` and the digest even when all findings match. No redeployment, wallet or test ETH is required for rechecking.

### EvidenceRegistry on Ethereum Sepolia

The developer deployed the registry on 2026-12-22. Use this existing contract for B10 integration. No redeployment is needed.

| Field | Verified value |
|---|---|
| Chain ID | 11155111 |
| Contract | [`0xD35C872A6Bd7D36065c36EE2b54e807561B0953C`](https://sepolia.etherscan.io/address/0xD35C872A6Bd7D36065c36EE2b54e807561B0953C) |
| Deployment transaction | [`0xc6998a859f9b7d1c5a6e03521816d9cab00ca8dfed692dcc3aaf161713c36d05`](https://sepolia.etherscan.io/tx/0xc6998a859f9b7d1c5a6e03521816d9cab00ca8dfed692dcc3aaf161713c36d05) |
| Sender | `0x1D35b2E18936a0e792624f6fEee5A70c58d9154b` |
| Block and receipt | 12388467, status 1 (success) |
| Build | Solidity 0.8.30, Prague, contract source at `7c33f7f` |
| Runtime Keccak-256 | `0x3e34adef05b34cd2ae1c5afdc5250fe1d678dedc4fd25bb0bba22d186a04a15e` |

PublicNode and dRPC agreed on the deployment transaction and receipt. At block 12388480 the runtime code matched the B10.3C artifact byte for byte. A read-only lookup of the all-zero digest returned no record. See [B10.3E in the development log](DEVLOG.md) for gas costs and balance checks.

**Independent deployment check (read-only).** Compare the Sepolia chain ID, deployment transaction, receipt status, block, sender and created address with the table. With a historical RPC, compare `eth_getCode` at block 12388480 to `deployedBytecode` in the [local build](#reproduce-the-local-contract-tests) artifact `artifacts/contracts/EvidenceRegistry.sol/EvidenceRegistry.json`. Compare the Keccak-256 of the runtime bytes with the table. The original read-only checks are recorded in [B10.3E](DEVLOG.md#2026-12-22--b103e--independent-sepolia-deployment-verification). A missing historical response leaves the check unresolved.

### B10.7 – Independent report recheck

1. Under **Import JSON report**, choose the original report. Import validates the file and calculates its canonical Keccak-256 digest locally. No wallet or backend is needed.
2. Under **Check Sepolia registration**, load a separate UTF-8 JSON reference file (up to 4 KiB) or paste the JSON copied after direct confirmation. Keep the original file and trusted reference separate. The single digest field above this section is only for local comparison.
3. Select **Check registration**. The app checks PublicNode first and may retry through dRPC. It sends the original reference digest and transaction hash, never the report or a replacement digest from an edited file.

The reference must contain exactly four unique fields: numeric `chainId` 11155111, the deployed `contractAddress` listed above, and two 32-byte hex strings with a 0x prefix, `digest` and `transactionHash`. The app uses its fixed registry address. It checks the current record under the reference digest, then verifies the direct transaction, receipt, block and historical record. The original submitter and registration time must agree across both reads.

#### Manual recheck results (developer reported, 8/8 passed)

Use the saved direct registration with MetaMask disconnected. Work on copies for edits. No new registration is needed.

| Test | Action | Expected and observed result |
|---|---|---|
| I01 | Load the original report and direct reference | Integrity verified |
| I02 | Change only JSON whitespace | Integrity verified |
| I03 | Change a valid claim amount string and keep the original reference | Digest mismatch after the direct link is verified |
| I04 | Substitute a well-formed unregistered digest in a copy of the reference | No registration found |
| I05 | Supply an incorrect chain ID | Invalid reference |
| I06 | Use the contract deployment transaction hash | Invalid reference after the null-destination fix and manual retest |
| I07 | Check without a network connection | Evidence unavailable, no integrity verdict |
| I08 | Clear the reference during a pending check | No stale result |

Automated tests also cover reordered JSON keys, duplicate and extra reference fields, unsupported contracts and inconsistent transaction or registry evidence.

A match establishes integrity relative to that trusted reference. It does not re-run the Mainnet investigation or establish factual accuracy, ownership or authorship. Read failures and unavailable historical data do not establish that a report was changed.

### Optional registration of a new report

**This action sends a Sepolia transaction.** It is outside the read-only demonstration. Use a test-only MetaMask account on Sepolia with test ETH for gas.

**B10.5 – Optional digest submission.** Below report import, **Connect wallet** requests MetaMask access. **Register digest** applies only to the current completed verification, never an imported file. Check the displayed digest and Sepolia account. Approval in MetaMask can spend test ETH and publicly associate the address with the digest. The JSON stays local. Reject any open prompt if the report, account or network changes.

The app checks for an existing record before requesting submission. A submitted transaction is unconfirmed. Rejection allows a manual retry. A submitted, duplicate or uncertain result blocks another attempt for that digest in this page session. Check wallet activity before retrying after a reload.

### B10.6 – Registration confirmation and reference

The developer reported that **R01–R05 passed for direct registration**, including a successful live Sepolia registration. Confirmation requires a direct transaction to EvidenceRegistry with exact `register(bytes32)` calldata. A wallet can wrap the call in an EIP-7702 delegation. Such a call may register the digest successfully but cannot produce a supported reference. Check the original transaction before retrying. Do not register an already recorded digest again.

After MetaMask returns a transaction hash, the app keeps the original digest, submitting account and hash together for the lifetime of the page. Editing the form, switching networks or changing accounts leaves these entries intact. Save the hash before reloading or closing the page.

The app checks PublicNode first and may repeat the full check once through dRPC. **Check status** repeats only the read requests. No check can resend a transaction.

| Status | Meaning |
|---|---|
| Pending | The transaction is visible but has no block or receipt yet. Check again later. |
| Failed | The receipt reports unsuccessful execution. |
| Unavailable | The RPC could not establish the result. Check again before considering any new action. |
| Mismatch | Transaction or registry details disagree with the original submission. No reference is issued. |
| Confirmed | The successful receipt and transaction match the expected sender, registry and register call. The registry entry matches the sender and block time. This checks inclusion, not finality. |

Use **Copy registration reference** after confirmation. Save the JSON object containing `chainId`, `contractAddress`, `digest` and `transactionHash` separately from the original report. If clipboard access fails, select the displayed JSON manually. The report file and digest remain unchanged.

### B10.8 – Final acceptance review (23 December 2026)

**Approved by the developer.** The direct Sepolia workflow met the B10 criteria in the [approved plan](EvidenceCheck-Project-Plan.pdf), pages 5–7 and 10. The developer reported 24/24 manual passes. The live direct registration and recheck used the following separate reference. It belongs to the saved report and must not be added to the report JSON.

```json
{
  "chainId": 11155111,
  "contractAddress": "0xD35C872A6Bd7D36065c36EE2b54e807561B0953C",
  "digest": "0x0b9f1b72e38c7fab02e093b82c00a1e732fe43bd051958d3b7e37e520c5e0fec",
  "transactionHash": "0x00b3735b8588976aed81e2a9b8f0fcfd222d140a66901612942a2d25d3410d81"
}
```

[Direct registration transaction on Sepolia](https://sepolia.etherscan.io/tx/0x00b3735b8588976aed81e2a9b8f0fcfd222d140a66901612942a2d25d3410d81) · [Detailed evidence and limitations](DEVLOG.md)

| Evidence | Result |
|---|---|
| W01–W11 | 11/11 manual passes for optional MetaMask access, network and account changes, cancellation and wallet-independent reports |
| R01–R05 | 5/5 manual passes for the direct registration workflow, including live registration and a separate reference |
| I01–I08 | 8/8 manual passes, including detection of a changed amount and the corrected I06 deployment reference case |
| B10 offline run | 423 application tests and 4 deployment guard tests passed. Vite production build passed. |
| Existing contract evidence | 11/11 Hardhat tests passed in B09. C06–C09 rejected same-wallet and other-wallet duplicates and preserved the original record. B10.3E matched deployed runtime code to that build. |

### Sepolia read fallback (B11.3)

During a developer check of the hosted app, PublicNode returned the correct mined transaction but `eth_getTransactionReceipt` returned `null`. The developer confirmed that https://sepolia.drpc.org returned a successful receipt and matching historical registry record. Its CORS preflight from the Vercel production origin returned HTTP 204. Future browser requests can still fail.

Both confirmation and independent recheck start with PublicNode. For unavailable or incomplete evidence, the browser discards that attempt and starts again on dRPC, including the latest lookup for rechecks. Each provider must independently pass the chain, direct transaction, receipt, block and historical registry checks. The reviewer CSP permits both RPC origins. A retry can add latency and expose public identifiers to both providers. Neither receives the report.

A changed report does not affect retry eligibility. Both providers look up only the original reference digest and transaction hash. Once the registration is verified, a different local digest always produces **Digest mismatch**. If the registration cannot be verified, the app reports the registration outcome instead.

Invalid references, missing registry records, pending transactions, reverts and contradictory registration evidence stop retries. A failed or contradictory receipt stops verification before the transaction request. A missing block hash or number permits a retry only if no supplied identifier conflicts with the receipt. If neither provider supplies enough evidence, verification remains unavailable. There is no provider consensus or guarantee of historical access.

**Limits for the demonstration.** Use the saved report and reference for read-only rechecks. Only direct registry calls are supported. A delegated EIP-7702 call can succeed on-chain yet fail confirmation. One provider must supply all required current and historical data. Confirmation establishes block inclusion, not finality. Save the reference before closing the page. Anyone with the digest can register first. The digest and submitting address are public. The temporary Zod risk acceptance covers controlled local development and Sepolia testing only.

## Test commands

**B12.3 verification approved on 25 December 2026.** A clean checkout of `3edea50` installed from the existing lockfiles with Node.js 24.21.0 and npm 11.19.0. Both local servers started, the health check returned HTTP 200 and Vite forwarded a malformed hash to the backend for local rejection. All **458 tests passed** (447 Node tests and 11 isolated Hardhat tests). The production build passed with 198 modules. Earlier counts describe individual milestones.

The offline tests required no private credentials. This run excluded live Mainnet and Sepolia requests. The [dependency warnings](#dependency-warnings) remain open. See the [verification record](DEVLOG.md#2026-12-25---b123-final-verification) for installation details and link-check limits.

The verified baseline `67105b8` records these 458 automated tests and the [ten planned evaluation cases](EVALUATION.md#appendix-b--mainnet-claims). A [separate run](DEVLOG.md#2026-12-30---reviewer-access-and-written-feedback) at `c0cee14` passed all 14 targeted reviewer tests.

Run the following commands from the repository root after installing the frontend dependencies.

### Offline application tests and build

```sh
node --test --test-isolation=none backend/test/*.test.js frontend/test/*.test.js blockchain/test/deploy.test.js
npm --prefix frontend run build
```

These tests use simulated provider responses and local servers. They include reviewer routing, fallback and deployment guards. They require no wallet or provider credentials. The build writes `frontend/dist/`. The [isolated Hardhat procedure](#reproduce-the-local-contract-tests) runs separately on a local chain. Its setup can download packages and a compiler.

### Optional live Mainnet integration

Only run this after configuring both backend variables and checking remaining provider allowances.

```sh
node --env-file=backend/.env scripts/checkB08.mjs
```

Omit `--env-file=backend/.env` if both variables are already in the process environment. The script starts a temporary loopback server and reuses TX1 evidence. It consumes Etherscan and Alchemy quota. Browser lookups and Sepolia rechecks also use live services. None of these read operations submits a transaction.

## Local contract registry (B09)

[EvidenceRegistry.sol](blockchain/contracts/EvidenceRegistry.sol) accepts a 32-byte digest. The browser uses its Sepolia deployment for optional registration and independent rechecks. The B08 report stays local.

- `register(bytes32 digest)` uses the digest as the unique key. The first successful call records the caller (`msg.sender`) and the registration block time (`block.timestamp`, Unix seconds). Every later attempt for that digest reverts with `Digest already registered`. There is no update or delete function.
- `lookup(bytes32 digest)` returns `(exists, submitter, timestamp)`. An absent key returns false, the zero address and zero. The explicit flag also allows registration of the all-zero digest.
- Anyone who knows a digest can register first. The contract accepts arbitrary digests and cannot establish authorship, ownership, factual accuracy or report creation time. The registration block time is separate from the report's `verifiedAt`.

### Reproduce the local contract tests

Use Ubuntu 24.04 on WSL 2 with an ext4 home directory and Linux Node.js 24.21.0 installed through NVM (npm 11.19.0). Start Ubuntu Bash at the EvidenceCheck repository root. The following subshell prints a new temporary directory and copies only five inputs into it. Keep edits in the original repository. Run the entire block again for a fresh build. npm and Hardhat may need network access for packages and compiler downloads. No wallet, provider credentials or running server are required.

**Keep blockchain installations outside OneDrive.** On the tested machine Windows Smart App Control blocked the Windows EDR binary. Earlier installs on the Windows mount encountered file locks and permission errors. Keep the Linux installation separate from Windows dependencies. The Linux workflow keeps dependencies, artifacts and build output off the synchronized drive.

```bash
(
  set -eu
  src=$PWD/blockchain
  export PATH=$HOME/.nvm/versions/node/v24.21.0/bin:/usr/bin:/bin
  cd "$HOME"
  test "$(findmnt -no FSTYPE -T .)" = ext4
  test "$(node -p process.platform)" = linux
  which node npm
  node -v
  npm -v
  work=$(mktemp -d "$HOME/evidencecheck-b095.XXXXXXXX")
  cd "$work"
  pwd
  mkdir contracts test
  files="package.json package-lock.json hardhat.config.js contracts/EvidenceRegistry.sol test/EvidenceRegistry.test.js"
  for f in $files; do cp "$src/$f" "$f"; done
  test "$(npm prefix)" = "$work"
  npm ci --no-fund
  npm ls --depth=0
  npm ls @nomicfoundation/edr-linux-x64-gnu zod
  ./node_modules/.bin/hardhat compile
  node --test test/EvidenceRegistry.test.js
  for f in $files; do cmp "$src/$f" "$f"; done
  echo "All five files match"
)
```

On 2026-12-22 Hardhat 3.25.0 compiled one Solidity source with solc 0.8.30 (Prague). The [Node.js tests](blockchain/test/EvidenceRegistry.test.js) used hardhat-ethers 4.2.3, ethers 6.18.0 and Linux x64 GNU EDR 0.27.2. All 11 passed on isolated in-memory networks. The final comparisons confirmed that the five inputs still matched the repository.

| Tests | Verified behavior |
|---|---|
| C01–C05 | Missing record, successful registration, lookup, caller address and timestamp from the receipt's block |
| C06–C09 | Same-wallet and other-wallet retries rejected with the expected reason, all original fields preserved |
| C10–C11 | Independent digests for one wallet and registration of the zero digest |

### Dependency warnings

The B10 audit reported four high-severity findings in the Hardhat dependency tree. The earlier detailed audit traced them to [Zod 3.25.76](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5). The suggested forced fix would downgrade Hardhat to version 2. Keep the lockfile and review compatible fixes separately. npm also flagged the esbuild 0.28.2 postinstall script as lacking explicit approval under `allowScripts`. No approvals or dependency versions were changed.

## Historical contract deployment

These notes describe the recorded deployment for audit purposes. Skip this section for normal use, read-only verification and local contract testing. [DEVLOG.md](DEVLOG.md) preserves the original workspace details, artifact checks, deployment and independent read-back in B10.3.

### B10.2 – Original deployment preparation

Run the offline checks from the repository root with Node 24.21.0:

```sh
node --test --test-isolation=none blockchain/test/deploy.test.js
```

These tests use simulated connections and receipts. They need no installed packages, wallet, network or credentials. Importing [deploy.js](blockchain/scripts/deploy.js) does not start deployment. Running it without the explicit `--deploy-sepolia` argument exits with an error.

The following notes describe the original deployment. Running the script again would create another contract. The script uses ethers directly and does not change Hardhat's local network configuration.

- Set `SEPOLIA_RPC_URL` to a reviewed HTTPS endpoint in the deployment process only. Prefer a public endpoint without credentials. Verify the provider independently.
- Set `SEPOLIA_KEYSTORE` to the absolute path of an encrypted ethers-compatible JSON keystore for a dedicated test-only account. Keep it outside the repository and synced folders, readable only by the owner (WSL mode 600). The script checks path syntax only.
- Supply the password through a private pipe from a trusted local secret manager that writes only the password and closes the stream. Never put secrets in command arguments, shell history, environment files, frontend variables, debug traces or logs. Direct terminal input is rejected.
- Before sending, review the artifact, account, test ETH balance and estimated fee. The script queries `eth_chainId` before opening the keystore and pins the transaction to chain 11155111. A matching chain ID alone cannot authenticate an RPC provider.
- Save the public transaction hash. After one successful confirmation, independently check the address, deployed runtime code and registry lookup. On interruption or failure, check account activity and any known hash before considering another attempt.

### B10.3B – Original dedicated Sepolia deployer setup

The developer completed this setup. No new deployer or deployment is needed for registration or rechecking.

The original setup used Ubuntu WSL 2 on ext4 with the locked blockchain dependencies. The [wallet creation script](blockchain/scripts/create-sepolia-wallet.sh) required the explicit `--create-sepolia-wallet` flag, hidden password entry and a private home directory outside Git and cloud sync. It wrote an encrypted keystore at `$HOME/.evidencecheck-sepolia/deployer.json`. The directory and file permissions were 700 and 600 respectively. Deployment used the compiled artifact and the separately guarded [deployment script](blockchain/scripts/deploy.js). Repeating these steps would create a different wallet or contract.

## Temporary reviewer hosting

The temporary Vercel environment supported B11 evaluation. It is separate from the local application. Render preparation stopped at card verification. The live results below identify the deployments tested and do not indicate whether a deployment is still accessible.

On 30 December 2026, `c0cee14` introduced temporary password-free access through `REVIEWER_PUBLIC_UNTIL_UTC` after browser authentication problems. The review windows and lookup restrictions still applied. Basic authentication was configured to resume automatically at expiry. The runbook below describes the original authenticated setup.

### B11.3 live acceptance (2026-12-25)

The developer performed these checks manually across two deployments. The separate automated fallback tests used mocked RPC responses.

| Deployment | Hosted check | Developer-confirmed result |
|---|---|---|
| Preceding reviewer deployment | Direct ETH verification | Supports |
| Preceding reviewer deployment | ERC-20 historical precision | Verified at 6 decimals |
| Production `5ce34d7` | Original report | Report integrity verified |
| Production `5ce34d7` | Tampered report | Digest mismatch |
| Production `5ce34d7` | dRPC fallback | The browser Network panel showed seven successful dRPC requests before the app verified the original report. |

### Historical B11.2 Vercel configuration

The following runbook records the temporary setup, including the original review dates and removal procedure. Skip it for local use. It grants no deployment approval. The older standalone reviewer server additionally requires `PORT` and uses a rolling daily budget. The Vercel function uses the fixed review window below.

### Architecture and configuration

One project serves the Vite production build and the original API over HTTPS. The root [vercel.json](vercel.json) selects **Other** and runs the existing Vite build in `frontend/`. Only `reviewer-public/robots.txt` is public. The [Node function](api/reviewer.mjs) includes `frontend/dist/**` privately and reuses the B11.1 authentication handler for HTML, JS, CSS, health and API requests. Never set the public output to `frontend/dist` or the project root to `frontend`. That would bypass the intended protection. There is no separate backend URL, Vite development server, start command or PORT setting.

| Setting | Required value |
|---|---|
| Project | Dedicated Hobby project, repository root, Framework Preset **Other**, Node.js **24.x** |
| Install | From vercel.json: unset the four credentials, then `npm --prefix frontend ci --include=dev --no-audit --no-fund` |
| Build | From vercel.json: unset the four credentials, then `npm --prefix frontend run build` |
| Public output | `reviewer-public` only |
| Function | `api/reviewer.mjs`, 90 seconds maximum, Fluid compute enabled |
| Routing | The explicit `/` rewrite to `/api/reviewer` precedes the wildcard so the root reaches the authenticated handler without a path parameter. Direct function URLs require the same authentication. |

See [Node runtime](https://vercel.com/docs/functions/runtimes/node-js), [Vite](https://vercel.com/docs/frameworks/frontend/vite), [project configuration](https://vercel.com/docs/project-configuration/vercel-json) and [function duration](https://vercel.com/docs/functions/configuring-functions/duration).

### Historical setup requiring separate approval

1. Use a personal Hobby account with free capacity remaining. Check Vercel requests, compute, transfer and firewall usage, Etherscan daily requests and Alchemy remaining compute units. Use free-only provider accounts with paid overages disabled. Stop if eligibility, capacity or cost is uncertain. Use newly issued credentials if any prior value has been disclosed.
2. After approval of the deployment revision, prepare a clean snapshot of **only the approved commit**. In Ubuntu Bash at the repository root, verify the displayed revision against the approved hash. Use the existing authenticated [Vercel CLI](https://vercel.com/docs/cli/link) outside the app. No CLI dependency is required in the repository. Do not upload the developer working directory or connect the main branch.

```bash
git branch --show-current
git status --short
git rev-parse HEAD
```

Continue only on a clean `reviewer-deployment` at the approved deployment commit. Run in the same shell:

```bash
review=$(mktemp -d)
git archive HEAD -- .vercelignore package.json vercel.json api reviewer-public backend/src frontend | tar -x -C "$review"
cd "$review"
vercel link
```

3. In the link prompts, select the Hobby scope and create a dedicated project (or link an empty reviewer project). Use `./` as root. Decline environment downloads and automatic Git integration. Linking is separate from publishing. In Project Settings confirm the table above, leave dashboard build overrides off and keep [Node 24.x](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions). Never use a preview or an existing unrelated app for these secrets.
4. In **Settings → Environment Variables** add the following for **Production only** before deploying. Mark credentials sensitive. Use no `VITE_` prefixes, command-line secret arguments, local env uploads, wallet keys or keystores. The deployment commands remove the four credentials from the frontend install and build subprocesses. Never print environment values.

| Variable | Value to provide privately |
|---|---|
| `REVIEWER_USER` | Temporary username, 1–64 ASCII letters, digits, dot, underscore or hyphen |
| `REVIEWER_PASSWORD` | Unique password generated by a password manager, 20–128 printable ASCII characters without spaces |
| `ETHERSCAN_API_KEY` | Free Mainnet API key for public transaction, receipt and block evidence |
| `ETHEREUM_ARCHIVE_RPC_URL` | Alchemy Mainnet HTTPS endpoint at `eth-mainnet.g.alchemy.com` with its private `/v2/` key path, used only for historical ERC-20 precision |
| `REVIEWER_START_UTC` | Required inclusive UTC start. Example for this review: `2026-12-23T12:00:00.000Z`. Choose the actual start after allowing time for deployment and firewall checks. |
| `REVIEWER_END_UTC` | Required exclusive UTC end. Set `2026-12-29T00:00:00.000Z` for this review. Access ends at the beginning of 29 December UTC. |

Use the exact format `YYYY-MM-DDTHH:mm:ss.sssZ` for both values. The end must be later than the start and at most 168 hours later. With the intended expiry the earliest valid start is `2026-12-22T00:00:00.000Z`. Missing or invalid settings fail closed (503). Before the start and at or after the end every application request returns 403, including requests using previously accepted credentials. First access and cold starts never move either boundary. Expiry cannot erase files already downloaded or close a loaded browser tab.

5. In **Firewall → Configure → New Rule**, set a [WAF rate limit](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting) for **Request Path starts with `/`**, **Fixed Window**, **60 requests per 600 seconds**, **IP** key, **Too Many Requests (429)**. Save and publish the rule. Use one project-wide rule without host, query or method exclusions. It must match ordinary pages, assets, `/api/transactions/...`, the direct function endpoint `/api/reviewer` and `/api/reviewer?reviewPath=...`. A transaction-path-only rule misses direct function access. Hobby includes one rate-limit rule. Confirm the rule is active for both direct and rewritten URLs before sharing. If configuration is unavailable until first deployment, schedule the start far enough ahead to activate the rule while access is closed.
6. Only after explicit deployment authorization, from the linked clean snapshot run `vercel --prod` once. The [first deployment can be production even without this flag](https://vercel.com/docs/cli/deploy). Check the build output for one Node function and no public application assets. Never deploy from main. Do not disable platform protections on unrelated projects.
7. Test only the HTTPS production URL in a private browser. Outside the window expect 403. Within it, confirm 401 without Basic credentials on `/`, `/index.html`, a known JS and CSS URL, `/health`, `/api/reviewer` and `/api/transactions/bad`. With valid credentials expect the UI, JS, CSS and health to return 200 and the malformed hash to return 400 without provider calls. Ensure `/.env` and source files are inaccessible. Wait at least one second between API probes. Stop if any protected content is public. Send the URL and temporary password through separate private channels. Never embed credentials in URLs or screenshots.
8. Keep the session supervised. Close private windows and remove the temporary deployment/project after the review, including old deployment URLs. Revoke temporary credentials and check final usage. Editing environment variables alone does not remove access to previous deployments. Do not retain local copies of secrets.

### Capacity and limitations

- Each warm instance admits **one active lookup**, with a one-second cooldown after completion, up to 10 lookups per rolling minute and 30 per review window. A two-step claim uses two lookups. Invalid paths under the transaction prefix and provider failures consume slots. HTTP 429 supplies `Retry-After`. The current UI reports a generic retrieval error. Ten bad authorization headers within a minute temporarily block access to that instance, including legitimate users.
- One uninterrupted instance can make at most 90 Etherscan and 120 Alchemy requests over the **entire review window**. The 30-lookup budget does not refresh daily. For N independent instances, including replacement instances, budget up to 90 × N and 120 × N respectively. Alchemy requests have method-specific compute costs. Count up to 30 × N groups of one chain check, one block read and two historical calls. Longer windows allow more cold starts. Include concurrent local use when checking allowances. The Mainnet backend does not retry automatically.
- **There is no global quota guarantee.** Serverless scale-out, cold starts and redeployments create fresh counters and may also exceed provider burst limits. The fixed UTC window survives restarts with the same configuration. It blocks new requests after expiry. Requests already admitted can finish. The WAF counter is per IP and region, independent of application instances. It does not impose a global cap. Monitor provider dashboards throughout and stop early if usage is unexpected. If a hard shared budget is required, do not publish until a provider-enforced cap or an approved shared limiter exists.
- Browser Sepolia reads use PublicNode first and may repeat through dRPC. Reports remain local. Hosting logs can include public transaction identifiers and token addresses. A shared login cannot identify individual reviewers. The service has no wallet secrets. Use saved reports and references for access checks. No registration or deployment of a contract is needed.

### Offline verification

Run `node --test --test-isolation=none backend/test/reviewer.test.js` from the repository root. Tests cover configuration, access, rewrites, provider isolation and independent instances with a simulated clock. Build with `npm --prefix frontend run build` using the existing locked setup. Local tests do not establish Vercel packaging, hosted routing, TLS, WAF enforcement or actual provider quotas.

## Licences and provider terms

**All sources in this section were reviewed on 25 December 2026.** This is a technical inventory and a record of open questions. It does not certify compliance or establish redistribution rights.

### Dependency licences

The [frontend lockfile](frontend/package-lock.json) lists 57 package entries and the [blockchain lockfile](blockchain/package-lock.json) lists 93, excluding the two project roots. Counts include transitive dependencies, repeated entries and platform variants. The local backend uses Node built-ins. The [npm licence field](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/#license) records package declarations.

| Licence text | Frontend | Blockchain | Handover considerations |
|---|---:|---:|---|
| [MIT](https://opensource.org/license/mit) | 40 | 91 | Includes React, ethers and Hardhat. Retain the copyright and permission notices with copies or substantial portions. |
| [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) | 2 | 0 | Includes canonicalize and detect-libc. Check section 4 for licence copies, change notices, attribution and any applicable NOTICE file. |
| [MPL-2.0](https://www.mozilla.org/en-US/MPL/2.0/) | 12 | 0 | Lightning CSS and platform variants are development entries. If distributing covered executables, review covered source availability and notice duties under sections 3.1–3.2. |
| [ISC](https://opensource.org/license/isc) | 1 | 1 | Preserve copyright and permission notices for picocolors and semver. |
| [BSD-3-Clause](https://opensource.org/license/bsd-3-clause) | 1 | 0 | Preserve source-map-js notices, conditions and disclaimer in the applicable distribution form. Avoid implied endorsement. |
| [0BSD](https://opensource.org/license/0bsd) | 1 | 1 | tslib permits use and redistribution without a notice condition in the licence text. |

The installed versions and licence files for all 14 frontend entries outside the development set agreed with the lockfile categories. This check did not inspect every platform binary, compiler component or final browser bundle. Before redistributing a build, check exactly what it contains and supply the applicable licence texts and notices. No project-wide licence was inferred from dependencies or the contract's `UNLICENSED` marker.

### Service terms and open questions

| Source | Relevance to this handover |
|---|---|
| [Etherscan API terms](https://etherscan.io/apiterms) and [rate limits](https://docs.etherscan.io/rate-limits) | The indexed terms dated 15 June 2026 cover application integration and restrict copying and reuse. The AI section separately addresses external sharing and retention. Confirm current account rights for saved API-derived reports, test data and sharing with reviewers or a public repository. Educational use alone does not establish permission. The reviewed free tier lists 3 calls per second and 100,000 per day on selected chains. |
| [Alchemy terms](https://legal.alchemy.com/) and [throughput](https://www.alchemy.com/docs/reference/throughput) | Sections 2.1, 2.3 and 2.11 address permitted use, authorised users, volume and free-tier availability. Confirm account coverage for third-party review and remaining compute capacity. School approval covers project scope only. |
| [PublicNode terms](https://www.publicnode.com/terms) | Blockchain data may be displayed in applications. Respect usage limits, avoid endpoint resale and expect possible throttling or missing historical state. |
| [dRPC terms](https://drpc.org/terms-of-use), [Sepolia endpoint](https://drpc.org/chainlist/ethereum-sepolia-rpc) and [limits](https://drpc.org/docs/howitworks/ratelimiting) | The provider lists the public endpoint. Section 1.3 of its general terms describes account registration. Confirm how that requirement applies to anonymous browser fallback and external reviewers. Successful requests establish technical access only. |
| [Vercel terms](https://vercel.com/legal/terms), [Hobby plan](https://vercel.com/docs/plans/hobby) and [fair use](https://vercel.com/docs/limits/fair-use-guidelines) | Temporary hosting only. Check personal or non-commercial eligibility, usage limits and content handling, including the Hobby model-training provisions, before any further sharing. The local workflow does not use Vercel. |

Keep the demonstration reports outside Git pending a decision on sharing rights, privacy and developer approval. Even public addresses, transaction identifiers and timestamps can be linked to individuals. The review did not inspect account-specific agreements, dashboard settings or usage balances.

## Historical milestone results

These figures describe the individual development stages. See [test commands](#test-commands) for the consolidated handover results.

**B10.4 – Approved.** The developer confirmed all 11 manual browser tests passed. W01–W04 covered startup without a prompt, missing MetaMask, rejection and successful Sepolia connection. W05–W09 covered network changes in both directions, account switching, revocation and reconnection. W10–W11 confirmed wallet-independent export/import and preservation of results during network changes.

**B09 – Local registry verification passed.** The clean WSL build passed 11/11 contract tests. The existing 384/384 application tests and the Vite production build passed at that stage.

**B08 – Local reports and digest verification passed all documented checks.** The developer confirmed [11 manual checks](#b08-manual-browser-tests). After the submitted-reference change, 384/384 automated tests passed and the production build passed.

**B02 – Etherscan API integration is technically complete** within the API limitations above. All 21 offline tests passed. On 16 December 2026, live TX1 requests confirmed the hash, sender, recipient, value (0.1 ETH), block number (25,286,315), successful execution and block time (10 June 2026 at 10:01:23 UTC) from Appendix B of the [approved project plan](EvidenceCheck-Project-Plan.pdf). See the [development log](DEVLOG.md) for test results and limitations.

**B03 – Input and validation is complete.** All 10 automated validation tests, the production build and the developer's six manual browser checks passed.

**B04 – Direct ETH verification is complete.** All 82 automated tests and the frontend build passed. The developer confirmed that all manual browser checks passed, including T01, T03–T05, T09, T10, technical errors, transfer type restrictions and stale results. See the [development log](DEVLOG.md) for results, limitations and Codex contributions.

**B05 – Direct ERC-20 verification is technically complete.** The live TX2 integration, manual browser checks, 189 automated tests and production build passed. The school approved Alchemy for historical precision on 22 December 2026.

**B06 – Two-step ETH verification is technically complete.** All 16 manual browser checks passed. Live integration returned Supports for T06, Contradicts for T07 and Insufficient evidence for T08 fund continuity. All 260 automated tests, including the updated label rendering test, and the production build passed after the wording change. See the [development log](DEVLOG.md) for limitations and AI contributions.

**B07 – Classification and reasoning is technically complete.** The developer confirmed [all 14 manual browser tests](#b07-manual-results). All 345 automated tests and the production build passed after the presentation changes. Live integration covered T01, T02 and T06–T08. T03–T05 reused the live TX1 response. The automated integration check for T09 used a simulated HTTP 404. Codex assisted with implementation, automated checks, live integration and documentation.
