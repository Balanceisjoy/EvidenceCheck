# B11.4 Technical evaluation

**Technical evaluation approved by the developer · 25 December 2026 · Written external feedback received on 30 December 2026**

All ten Appendix B cases produced the expected outcomes in the recorded tests. The clearest boundary is the result for TX1 and TX3. The records support two transfers in order. They do not establish that the same funds moved through both transfers. The developer also registered a report digest on Sepolia, verified the original report and detected an edited amount.

The documented results meet the technical acceptance criteria on page 10 of the [approved project plan](EvidenceCheck-Project-Plan.pdf#page=10). The [external review](#external-reviewer-feedback) provides qualitative evidence of how the reviewer interpreted the results.

## Evidence and method

The B11.4 evaluation used the [project plan](EvidenceCheck-Project-Plan.pdf) (pp. 3–7 and Appendix B, pp. 9–10), [README](README.md) and [development log](DEVLOG.md) at revision `459bd9c`. The developer approved the technical evaluation recorded in `1a1e4fb`. The results below summarise the tests available at that point. [B12.2 handover checks](DEVLOG.md#2026-12-25---b122-final-documentation-and-handover) are recorded separately.

- **Live integration** used public chain responses through the application. **Replay** reused a previously retrieved response to isolate a change in the claim.
- **Manual** identifies a developer-performed browser or wallet check. A manual check may use live evidence, a saved file or deliberately invalid input.
- **Simulated** identifies controlled responses or a local test chain. These tests establish behaviour under the supplied conditions. They cannot establish provider availability or production behaviour.

The [B11.3 review corrections](DEVLOG.md#2026-12-25---b113-review-corrections) record 447/447 automated Node tests, 11/11 separate local Hardhat tests and a successful production build. These counts exclude manual acceptance. Earlier milestone totals overlap and are not added together.

## Appendix B · Mainnet claims

The [fixture sheet](EvidenceCheck-Project-Plan.pdf#page=9) gives the full hashes, parties and token contract. Its explorer checks establish the inputs. The application results come from the [B07 browser results](README.md#b07-manual-results) and the [B07 integration and offline test records](DEVLOG.md). The table identifies the method behind each result. A pass means the outcome and reason matched the plan, including cases designed to contradict a claim.

Use Mainnet chain ID 1. A day runs from midnight UTC inclusive to the next midnight exclusive. The sequence window runs from 10 June 2026 00:00 UTC inclusive to 2 July 2026 00:00 UTC exclusive. Keep the Appendix B parties unless the case changes them.

| Case and input | Expected | Observed | Reason | Evidence source and method | Result |
|---|---|---|---|---|---|
| T01 · TX1, 0.1 ETH on 10 June | Supports | Supports, 5 matches | Sender, recipient, value of 100000000000000000 wei, successful execution and time matched. | B07 live Etherscan V2 transaction, receipt and block. Browser check 1. | Pass |
| T02 · TX2, 100 USDC on 13 July | Supports | Supports, 6 matches | The specified contract emitted the matching Transfer at log index 791. Its 100000000 base units equal 100 tokens at 6 decimals. The event identifies the recipient even though the outer call targets the token contract. | B05/B07 live Etherscan receipt and Alchemy historical calls at blocks 25523469 and 25523470. Browser check 2. | Pass |
| T03 · Claim 5 ETH for TX1 | Contradicts | Contradicts, amount | TX1 transferred 0.1 ETH. A separate one-wei increase also failed exact comparison. | B07 replay of live TX1 with changed amount. Browser check 3. | Pass |
| T04 · Use TX1's sender as its claimed recipient | Contradicts | Contradicts, recipient | The transaction destination differs from the claimed address. Adding a wrong amount preserved both reasons. | B07 replay of live TX1 with changed recipient. Browser check 4. | Pass |
| T05 · Claim TX1 occurred on 11 June | Contradicts | Contradicts, time | The block time was 10 June at 10:01:23 UTC, before the claimed interval. | B07 replay of live TX1 with changed window. Browser check 5. | Pass |
| T06 · TX1 then TX3, 0.1 and 260 ETH | Supports | Supports, 12 matches | Both legs passed five checks. TX1's recipient sent TX3. Block 25286315, index 97 precedes block 25435264, index 196. | B06/B07 live Etherscan reads for both legs. Browser check 6. | Pass |
| T07 · Reverse references and corresponding leg details | Contradicts | Contradicts, 3 conflicts | The second sender failed the claimed intermediate address check. The observed link broke and block order reversed. | B06/B07 live TX3 then TX1 with reversed inputs. Browser check 7. | Pass |
| T08 · Infer continuity of the same funds from T06 | Insufficient evidence for continuity | Insufficient evidence for continuity. Sequence still Supports. | A shared address and chronological order do not identify which funds financed the outgoing transfer. | B07 separate continuity assessment on the live T06 result. Browser check 8. | Pass |
| T09 · Simulate unavailable TX1 evidence | Insufficient evidence | Insufficient evidence, no verified block reference | Missing observations establish no conflict with the claim. A technical error alone would not demonstrate this outcome. | B07 simulated HTTP 404. Browser check 10 separately used a missing hash. No live TX1 outage is claimed. | Pass |
| T10 · Shorten the hash or reverse the date range | Validation error before lookup | Both inputs rejected locally | The hash must contain 32 bytes and the start must precede the end. Neither input permits retrieval. | B03/B07 automated validation and browser check 11 with invalid inputs. No chain evidence required. | Pass |

## Report reproducibility and digest checks

The [B08 verification results](README.md#b08-verification-results), [manual browser checks](README.md#b08-manual-browser-tests) and DEVLOG B08 R01–R24 distinguish reproducing a finding from reproducing a file. The application validates versioned JSON, canonicalises it under RFC 8785, encodes it as UTF-8 and computes Keccak-256. Exact amounts use decimal strings. The verification time is part of the hashed content.

| Test and method | Expected and observed | Result |
|---|---|---|
| Export and import T01, T02, T06/T08 and T03 using live evidence in memory (R01–R05, R15) | All four files retained their results and digests, including the separate continuity assessment. | Pass |
| Export the same result twice, then change whitespace and object key order (manual M01–M03 and automated R07–R09) | Repeated exports agreed. Equivalent JSON preserved the digest. | Pass |
| Edit the claim from 0.1 to 5 ETH (manual M04). Independently edit reasons, limits, time or the second leg (offline R10–R14). | Each content change altered the digest. The edited amount remained valid JSON but failed comparison with the trusted original. | Pass |
| Import malformed JSON, duplicate keys or an unsupported version (manual M05A–C and offline R16–R19) | Validation rejected the files before comparison. | Pass |
| Repeat T01 using the same cached live response (R24) | Findings stayed identical. A new verification time produced a different digest as expected. | Pass |

**Interpretation.** A match ties the canonical content to the digest in a separately trusted registration. A mistaken claim can be recorded faithfully. Establishing factual accuracy requires checking the underlying evidence. The submitting address alone cannot establish authorship, identity or ownership. Anyone who knows a digest can register it first.

**Reproducing the demonstration.** The [recorded reference](README.md#b108--final-acceptance-review-23-december-2026) belongs to one saved report. The original and edited files remain outside Git. A new T01 export cannot reproduce that digest because the verification time changes. The B08 edit above and the later demonstration copy use different replacement amounts.

## Registry and Sepolia acceptance

**Local contract tests.** The [Hardhat results](README.md#local-contract-registry-b09) cover a simulated chain. C01–C05 confirmed absence, registration, lookup, caller and block timestamp. C06–C09 rejected duplicates from both the original and a different wallet and preserved the first record. C10–C11 confirmed independent digests and the zero digest. All 11 passed. The manual Sepolia summary does not establish that both duplicate attempts were repeated live.

**Live deployment.** On 22 December 2026 the developer deployed [EvidenceRegistry](README.md#evidenceregistry-on-ethereum-sepolia) on Sepolia, chain ID 11155111, at `0xD35C872A6Bd7D36065c36EE2b54e807561B0953C`. The deployment receipt succeeded in block 12388467. PublicNode and dRPC agreed on the deployment transaction and receipt. At block 12388480 the runtime matched the local build byte for byte.

**Developer-performed acceptance.** The [B10.8 record](DEVLOG.md#live-direct-registration-and-manual-results) identifies the successful [direct registration](https://sepolia.etherscan.io/tx/0x00b3735b8588976aed81e2a9b8f0fcfd222d140a66901612942a2d25d3410d81) and its original digest `0x0b9f1b72e38c7fab02e093b82c00a1e732fe43bd051958d3b7e37e520c5e0fec`. The developer retained the report and reference separately.

| Manual series | Expected and observed | Result |
|---|---|---|
| W01–W11 · Wallet | Rejected access, wrong network, account changes and reconnection were handled. Report export and import worked without a wallet. | 11/11 pass |
| R01–R05 · Direct registration | A successful direct registration produced a separate reference for later verification. | 5/5 pass for the direct workflow |
| I01–I04 · Independent recheck | Original and whitespace-only versions matched. An edited amount gave Digest mismatch. An unregistered digest returned no record. | 4/4 pass |
| I05–I08 · Invalid or interrupted checks | Wrong chain and deployment hash were invalid. Disconnection gave unavailable evidence. Clearing the reference prevented a stale result. | 4/4 pass after retest. I06 initially returned unavailable for the deployment hash. |

## Hosted acceptance and RPC failure

The [B11.3 acceptance record](README.md#b113-live-acceptance-2026-12-25) covers two deployments. On the **preceding reviewer deployment**, the developer observed Supports for direct ETH and verified six-decimal historical ERC-20 precision.

During a live check, PublicNode returned the correct mined Sepolia transaction but `eth_getTransactionReceipt` returned `null`. The transaction alone could not establish successful execution. dRPC supplied a successful receipt and matching historical record. A production-origin CORS preflight returned HTTP 204. That preflight established browser access for the tested request, not the validity of the registration.

On **production commit `5ce34d7`**, the developer observed seven successful dRPC requests in the browser Network panel followed by **Report integrity verified** for the original report. The tampered report returned **Digest mismatch**. These were manual live observations.

Separate **mocked regression tests** exercised the retry rules. If PublicNode returns incomplete evidence, dRPC repeats the entire check, including the latest lookup for a recheck. Both attempts use the original reference. Partial results cannot be combined. A failed receipt or conflicting block identity stops verification. An edited report can still trigger a retry for missing registration evidence. Only after verifying the registration can the app decide whether the local digest matches.

## Deviations and remaining limits

- **Historical precision.** The plan specified Etherscan V2 for Mainnet retrieval. The school approved supplementary Alchemy archive reads on 22 December (DEVLOG, “School approval and historical ERC-20 precision”). Equal precision at the parent and execution block boundaries cannot rule out a temporary change within the block. Without sufficient precision evidence the app cannot confirm the token amount.
- **Reviewer access.** The [local workflow](README.md#quick-start) is the primary handover path. The temporary Vercel deployment supported asynchronous review, including a limited period of password-free access. A shared login cannot identify individual reviewers. Hosted technical checks provide no evidence of reviewer comprehension.
- **Hosting quotas.** Each warm Vercel instance allows 10 lookups per rolling minute and 30 per review window. New instances start with fresh counters. The firewall counts requests per IP and region, so neither limit guarantees a global cap on provider usage.
- **Dependency risk.** The temporary risk acceptance for [Zod 3.25.76 in the Hardhat dependency tree](README.md#dependency-warnings) covers only controlled local development and Sepolia testing. It does not extend to production use.
- **Registration scope.** A separate EIP-7702 delegated call succeeded on-chain but failed the direct target and calldata requirements (DEVLOG B10.7–B10.8). It is excluded from the direct pass. Confirmation establishes block inclusion without guaranteeing finality. Both RPC providers can lack historical data.
- **Planned exclusions.** Findings apply to the supplied references. The application does not discover transactions, inspect internal ETH transfers, trace longer paths or attribute addresses. A contradiction for one reference cannot rule out another payment.

## External reviewer feedback

On 30 December 2026 the reviewer gave a favourable written assessment of the degree project. They saw practical value in checking blockchain investigation reports and handing findings over to another analyst.

### Reported observations and limits

- **Transfer check.** The reviewer reported a successful personal test of a 1,000 USDT transfer with six matching checks. The developer did not independently reproduce this test. It is separate from the planned T02 case involving 100 USDC.
- **Interpreting results.** The reviewer valued the distinction between evidence that supports a claim, evidence that contradicts it and insufficient evidence. In discussing the two-step example in the guide, the reviewer recognised that two successive transfers in chronological order through a common intermediate address do not establish that the outgoing transfer used the same funds. This example illustrates the distinction between verifying the sequence (T06) and assessing continuity of funds (T08).
- **Report integrity.** The reviewer discussed I03, where the declared amount changed from 0.1 to 0.2 ETH while the observed amount and original verdict stayed unchanged. Comparing the edited report with a separately retained original digest reveals the change. A matching digest establishes that the report content matches the reference. Assessing factual accuracy still requires checking the claim against the underlying evidence.

The feedback does not document formal completion of every Appendix B acceptance criterion. It leaves the ten planned case results and 458 automated tests recorded at the verified baseline `67105b8` unchanged. The [later reviewer access tests](DEVLOG.md#2026-12-30---reviewer-access-and-written-feedback) concern hosting only.

### Recommendations for future development

The reviewer suggested the following improvements for future work outside the approved scope.

- State the final verdict more explicitly and show how many checks matched out of the total.
- Provide direct blockchain explorer links and access to the technical data behind each result.
- Briefly explain what a transaction hash and a token contract address identify.
- Compare transactions, receipts, events and blocks across independent providers. Identify discrepancies explicitly and explain how they affect the verdict. The existing Sepolia fallback retries an incomplete check without systematically comparing providers.
