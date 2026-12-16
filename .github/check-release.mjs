/*
 * Looks at a release the way an installed app will: the version, every file the lists name, and their checksums.
 *   node .github/check-release.mjs <folder> <version>
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const [folder, version] = process.argv.slice(2);
for (const [list, program] of [
  ["latest.yml", "applyboard-windows-setup.exe"],
  ["latest-linux.yml", "applyboard-linux-x86_64.AppImage"],
]) {
  const text = readFileSync(join(folder, list), "utf8");
  assert.equal(/^version: (.+)$/m.exec(text)?.[1], version, `${list} is for another version`);
  const files = [...text.matchAll(/- url: (.+)\n\s+sha512: (.+)/g)];
  assert.deepEqual(
    files.map(([, name]) => name),
    [program],
    `${list} names something else`,
  );
  for (const [, name, sha512] of files) {
    assert.equal(
      createHash("sha512")
        .update(readFileSync(join(folder, name)))
        .digest("base64"),
      sha512,
      `${name} doesn't match`,
    );
    console.log(`${name} ${version} is in order`);
  }
}
