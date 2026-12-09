# EvidenceCheck

## Project overview

EvidenceCheck is a blockchain development degree project. The planned locally runnable web application will check specific Ethereum Mainnet transfer claims against public transaction data and explain the evidence behind each outcome.

## Purpose

The project aims to make claim verification reproducible. A reviewer will be able to export a JSON report containing the claim, transaction references, observed facts, reasoning and limitations. Users will be able to register the report's digest on Sepolia and later re-import the report to check its integrity against that registration.

## Target audience

The project is intended for investigators, blockchain analysts and digital evidence reviewers who need to check and explain transfer claims. Students can use it to learn which conclusions transaction records support.

## Supported claim types

- **Direct ETH or ERC-20 transfer.** One manually supplied transaction hash. The planned checks cover the sender, recipient, asset, exact amount, successful execution and UTC time window. ERC-20 verification will use the specified token contract's Transfer event.
- **Two-step ETH transfer.** Two distinct manually supplied transaction hashes. The planned checks cover two successful transfers (A → B and B → C), the shared address, each amount, the UTC time window and transaction order.

## Verification outcomes

- **Supports.** The required facts match the referenced claim.
- **Contradicts.** Reliable evidence shows a mismatch in the referenced transaction or sequence.
- **Insufficient evidence.** Required data are missing, unavailable or too ambiguous to establish the claim.

## Project scope and limitations

Verification will use public Ethereum Mainnet data and user-supplied transaction hashes. Automatic discovery, internal ETH transfers, longer paths, fund tracing, address ownership, identity attribution and external evidence collection are outside scope. A supported sequence establishes two transfers in order. Continuity of the same funds requires separate evidence.

Sepolia report registration and integrity verification are mandatory project features. Users will choose whether to register each report. Reports will stay local, and each registration will record the digest, wallet address and block timestamp. A matching digest will confirm the report's integrity against its registration. The accuracy of the report and the submitter's identity require separate evidence. The application is planned to run without user accounts or a database.

## Planned technology stack

| Area | Planned technologies |
| --- | --- |
| Web interface | React and JavaScript |
| Mainnet evidence | Node.js and Etherscan API V2 |
| Report hashing | RFC 8785 canonical JSON, UTF-8 and Keccak-256 using Ethers.js |
| Registry and testing | Solidity and Hardhat |
| Testnet registration | MetaMask and Ethereum Sepolia |
| Version control | GitHub |

## Current development status

The project is in the planning and documentation stage. The approved [project plan](EvidenceCheck-Project-Plan.pdf) records public transaction fixtures checked against explorer records. Application and smart contract implementation and testing are planned.
