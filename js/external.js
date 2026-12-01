// Node CLI bridge for external processes (e.g. future Python tools under py/).
// Exposes selected JS functions over argv/stdin. Extend by adding entries to `fns`.
//
// Usage:
//   printf 'plaintext'      | node js/external.js encrypt
//   printf 'enc-<payload>'  | node js/external.js decrypt
//   node js/external.js encrypt plaintext
//
// Contract:
//   - stdout: function result (string, no trailing newline).
//   - stderr: error message on failure.
//   - exit 0 on success, 1 on function error, 2 on unknown function / bad usage.

import { encrypt, decrypt } from './utils/encryption.js';

const fns = { encrypt, decrypt };

async function readStdin() {
    let data = '';
    for await (const chunk of process.stdin) data += chunk;
    return data;
}

(async () => {
    const [, , name, ...rest] = process.argv;
    if (!name) {
        process.stderr.write(`external: missing function name. available: ${Object.keys(fns).join(', ')}\n`);
        process.exit(2);
    }
    const fn = fns[name];
    if (!fn) {
        process.stderr.write(`external: unknown function "${name}". available: ${Object.keys(fns).join(', ')}\n`);
        process.exit(2);
    }
    const input = rest.length ? rest.join(' ') : (await readStdin());
    try {
        const out = fn(input);
        process.stdout.write(typeof out === 'string' ? out : JSON.stringify(out));
    } catch (e) {
        process.stderr.write(`external: ${e?.message || e}\n`);
        process.exit(1);
    }
})();
