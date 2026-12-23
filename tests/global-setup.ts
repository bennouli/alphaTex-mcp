import { execSync } from 'node:child_process';

/**
 * The tests drive the built server in dist/, so every run starts from a fresh build.
 * The command is a constant; it goes through a shell because npm is a .cmd file on Windows.
 */
export default function setup(): void {
  execSync('npm run build', { stdio: 'inherit' });
}
