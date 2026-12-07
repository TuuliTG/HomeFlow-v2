import assert from 'node:assert/strict';
import { test } from 'node:test';

import { blockReason } from './guard-git-rules.mjs';

const blocked = [
  ['git push origin main', 'feature'],
  ['git push -u origin HEAD:main', 'feature'],
  ['git push origin +refs/heads/master', 'feature'],
  ['git -C repo push origin feature:main', 'feature'],
  ['git status && git push origin main', 'feature'],
  ['git commit -m "x"', 'main'],
  ['git push', 'main'],
];
const allowed = [
  ['git push -u origin feature', 'feature'],
  ['git push origin --delete feature && git switch main', 'feature'],
  ['git fetch origin main && git merge origin/main', 'feature'],
  ['git commit -m "merge main into feature"', 'feature'],
  ['git switch main', 'feature'],
  ['git log main..HEAD', 'main'],
  ['echo "git push origin main"', 'feature'],
];

for (const [command, branch] of blocked) {
  test(`blocks \`${command}\` on ${branch}`, () => {
    assert.ok(blockReason(command, branch));
  });
}
for (const [command, branch] of allowed) {
  test(`allows \`${command}\` on ${branch}`, () => {
    assert.equal(blockReason(command, branch), undefined);
  });
}
