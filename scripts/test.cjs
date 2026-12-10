const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const directory = path.join(root, 'tests');
const files = fs.readdirSync(directory).filter(file => /^verify-.*\.cjs$/.test(file)).sort();
let failures = 0;
for (const file of files) {
  const result = spawnSync(process.execPath, [path.join(directory, file)], { cwd: root, encoding: 'utf8' });
  if (result.error || result.status !== 0) {
    failures++;
    console.error(`FAIL ${file}`);
    console.error(result.error || `${result.stdout}\n${result.stderr}`);
  } else {
    console.log(`PASS ${file}`);
  }
}
console.log(`${files.length - failures}/${files.length} checks passed`);
process.exitCode = failures ? 1 : 0;
