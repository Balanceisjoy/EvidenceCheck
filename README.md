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

## Run the frontend locally

The frontend was tested with Node.js 24.21.0 and npm 11.19.0. From the repository root, install the locked dependencies and start the Vite development server.

```sh
cd frontend
npm ci
npm run dev
```

Open the local URL printed by Vite (usually http://localhost:5173/). The page displays **EvidenceCheck** and “Independent Blockchain Evidence Verifier”. Press Ctrl+C in the terminal to stop the server.

To check the production build, run `npm run build` from `frontend/`. Vite writes the output to `frontend/dist/`.

## Run the backend locally

The backend uses only the built-in Node.js HTTP module. No package installation or API key is required. From the repository root, run these commands in a separate terminal.

```sh
cd backend
npm start
```

Open [the health endpoint](http://127.0.0.1:3001/health) in a browser. The server listens only on this computer. Press Ctrl+C in the server terminal to stop it.

With Node.js 24.21.0 and npm 11.19.0, `GET /health` returned HTTP 200 with `Content-Type: application/json` and the following body.

```json
{"status":"ok"}
```

This check confirms that the local server responds. It makes no blockchain requests.

## Current development status

B01 is in progress. The React frontend displays the project title and subtitle and runs independently of the backend. The developer has verified both locally in a browser. The next step is to confirm the remaining B01 tasks before starting B02 (Etherscan API V2 integration). The approved [project plan](EvidenceCheck-Project-Plan.pdf) records public transaction fixtures for future verification tests.
