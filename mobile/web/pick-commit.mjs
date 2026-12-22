// Prints the commit the GitHub workflow publishes: the newest on main whose CI
// passed, the rule nightly.mjs follows on the PC (buildChecks.mjs, pickCommit).
// Unlike there, an answer that cannot be read stops the run: on GitHub `gh` is
// always there, so its silence means something is wrong.

import { execFileSync } from 'node:child_process';
import { pickCommit } from './buildChecks.mjs';

const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8' });
const shas = run('git', ['rev-list', '--first-parent', '-n', '30', 'origin/main']).split('\n').filter(Boolean);
const runs = JSON.parse(run('gh', ['run', 'list', '--workflow=ci.yml', '--branch', 'main', '--limit', '30', '--json', 'headSha,conclusion,status']));
const picked = pickCommit(shas, runs);
if (!picked.sha) {
  console.error(`::error::${picked.error}. Nothing was built.`);
  process.exit(1);
}
if (picked.warning) console.error(`::warning::${picked.warning}`);
console.log(picked.sha);
