#!/usr/bin/env bash
# Run manually from the reviewed WSL blockchain workspace.
set +x
set -euo pipefail
umask 077
ulimit -c 0

fail() { printf '%s\n' "$1" >&2; exit 1; }

[[ $# == 1 && $1 == --create-sepolia-wallet ]] || fail "Explicit creation flag required."
[[ -t 0 && -t 2 ]] || fail "Use an interactive terminal."
[[ $EUID != 0 && $(realpath "$HOME") == /home/* && $(realpath "$HOME") == "$HOME" ]] ||
  fail "Use a regular WSL user with a Linux home directory."
[[ -d node_modules/ethers ]] || fail "Run from the existing blockchain workspace."
unset NODE_OPTIONS NODE_DEBUG
node --input-type=module -e '
  import { version } from "ethers";
  if (process.platform !== "linux" || version !== "6.18.0") process.exit(1);
' || fail "Expected Linux Node.js and ethers 6.18.0."

unset passphrase confirmation
IFS= read -rs -p "New test wallet password: " passphrase
printf '\n' >&2
[[ -n $passphrase ]] || fail "Empty password."
IFS= read -rs -p "Confirm password: " confirmation
printf '\n' >&2
[[ $passphrase == "$confirmation" ]] || fail "Passwords differ."
unset confirmation

# Never reuse a directory or overwrite a keystore.
directory="$HOME/.evidencecheck-sepolia"
mkdir -m 700 -- "$directory" 2>/dev/null || fail "Cannot create a fresh keystore directory."
printf '%s' "$passphrase" | node --input-type=module -e '
  import { Wallet } from "ethers";
  import { writeFile } from "node:fs/promises";
  import { text } from "node:stream/consumers";

  try {
    const password = await text(process.stdin);
    if (!password) throw new Error();
    const wallet = Wallet.createRandom();
    const encrypted = await wallet.encrypt(password);
    await writeFile(process.argv[1], encrypted, { flag: "wx", mode: 0o600 });
    console.log(wallet.address);
  } catch {
    console.error("Wallet creation failed. Check the directory before retrying.");
    process.exitCode = 1;
  }
' "$directory/deployer.json"
unset passphrase
