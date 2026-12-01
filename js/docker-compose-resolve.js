import { execa } from 'execa';

/** @type {'v2' | 'v1' | null} */
let cachedMode = null;

/**
 * Prefer Docker Compose v2 (`docker compose`), fall back to v1 standalone (`docker-compose`).
 * Result is cached for the process lifetime.
 * @returns {Promise<'v2' | 'v1'>}
 */
export async function getDockerComposeMode() {
  if (cachedMode) return cachedMode;
  const v2 = await execa('docker', ['compose', 'version', '--short'], { reject: false });
  if (v2.exitCode === 0) {
    cachedMode = 'v2';
    return cachedMode;
  }
  const v1 = await execa('docker-compose', ['version', '--short'], { reject: false });
  if (v1.exitCode === 0) {
    cachedMode = 'v1';
    return cachedMode;
  }
  throw new Error(
    'Neither `docker compose` nor `docker-compose` is available. Install Docker Compose v2 (plugin) or the docker-compose v1 binary.'
  );
}

/** Options for the PDMLab `docker-compose` npm package (standalone v1 when needed). */
export async function getDockerComposeLibOptions() {
  const mode = await getDockerComposeMode();
  if (mode === 'v1') {
    return { executable: { standalone: true } };
  }
  return {};
}

/**
 * @param {string[]} composeArgs arguments after `docker compose` / `docker-compose` (e.g. ['up', '-d'])
 * @returns {Promise<{ file: string, args: string[] }>}
 */
export async function getDockerComposeExec(composeArgs) {
  const mode = await getDockerComposeMode();
  if (mode === 'v2') {
    return { file: 'docker', args: ['compose', ...composeArgs] };
  }
  return { file: 'docker-compose', args: [...composeArgs] };
}
