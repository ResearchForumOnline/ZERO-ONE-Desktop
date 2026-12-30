# Local ZMath checks

The inspector remembers the starting payload while you use the bit buttons. Try payload 16 and toggle bits 0, 1, 2 and 3. The edited word is 15877. It lies four bits from the starting word and two bits from payload 26. The inspector highlights all four changes and withholds the suggestion. Undo two changes to see the original candidate again.

Typing or pasting starts an independent inspection. Without an original, a candidate assumes at most two bit errors. A valid word alone cannot tell you where a value came from. The signed dot product uses exact words only.

## Compare signed weights

Expand **Compare signed weights**. The same raw weight read as a ZMath two’s complement value can change the answer. **Try cancellation** uses inputs 1 and 1 with weights 1 and −1. The correct products are 1 and −1. The misread products are −15 and 15. Both sums are zero. Change Input 1 to 2 and compare the new totals. Zero inputs are reported separately because their products stay zero.

## Offline search

Desktop's command palette and Mobile's app and help searches use the same rules in [search.zm](search.zm). For example, search for **pilot browser** on Desktop or **Fit3 voice** in Mobile's Apps tab. Order and spacing are flexible. Desktop lists the V14 inspector in the local OpenZero workspace only.

The renderer normalises text in memory and reports matches against each title, keyword list and description. ZMath decides whether all words matched, tracks the weakest match and ranks each entry. A whole title beats a prefix. Equal scores retain catalogue order.

The compiler enumerates all 160 transitions and ranks into a small TypeScript table. Lookup works on older WebViews without BigInt. The interactive inspector uses the separate generated integer module. Both paths are local and require no model, network or compiler at runtime.

## Reproduce

From the repository root with Node 24 and ZMath Code 0.1.16 on PATH, run

    node scripts/check-v14.mjs --host zmath

This checks the generated search table and integer module, every possible 14-bit input and all 524,288 combinations of received bits and known starting payload. It also verifies a signed dot product. For a search-only change, regenerate and verify with

    node scripts/search-table.mjs --write zmath
    node scripts/search-table.mjs --check zmath

To regenerate the inspector, use an unused output name, review the result and replace the bundled file in src. Run the full check again.

    zmath emit-host zmath/inspect.zm -o inspect.mjs

## Local model startup and reply budget

[The runtime program](runtime.zm) runs in Electron's main process through [the bundled CommonJS module](../electron/runtime.cjs). You can use Local AI offline without installing the compiler. The program checks the selected model's RAM requirement and the free blocks needed to finish a download with 512 MiB left over. It uses the smaller of the available CPU allocation and online count, halves it and keeps the result between one and eight workers.

On a 16 GiB machine the context is 8,192 tokens. A requested 2,048-token reply leaves 5,632 tokens for the measured input after a 512-token allowance for template and control text. The host tokenizes a single snapshot of the conversation and uses the same snapshot for generation. An over-budget request stops before generation. This check uses the server's token count of the serialized input plus the allowance. It is an estimate of the final formatted prompt.

The host owns file verification, the loopback process and conversation text. Only sizes, message lengths and counts enter the ZMath program. The Node fixture uses a local test engine adapter and makes no model download.

Use Node 24. The first check uses ZMath Code 0.1.16 to compare a fresh ES module with the installed decisions. The second requires the 0.1.13 script emitter to verify CommonJS output. Substitute paths to each compiler.

    node scripts/check-runtime.mjs zmath-0.1.16 mjs
    node scripts/check-runtime.mjs zmath-0.1.13 cjs
    node --test electron/managed-local-runtime.node.cjs

After a policy edit, choose an unused filename in the repository root, for example `zmath-0.1.13 emit-host zmath/runtime.zm -o runtime.cjs`. Review this output, replace `electron/runtime.cjs` with it and repeat both checks. Keep the generated module in the Electron payload.

When a server restarts an interrupted download with a full response, the ZMath policy identifies it separately from a checked range. The host writes from the start without first truncating the partial. Only the exact pinned size and complete digest permit a model to load.

## Batch inspection

Open **Check a list of V14 words** in the inspector. Paste up to 128 words, review invalid or unresolved entries and select any valid row to inspect the original bits. The list is processed locally and suggestions are never applied automatically. The inspection_status function in inspect.zm classifies each word.
