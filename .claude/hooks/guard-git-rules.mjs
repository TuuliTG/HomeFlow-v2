// Pure rules for guard-git.mjs, kept apart so they can be tested (`npm run test:hooks`).
const PROTECTED = ['main', 'master'];
const GIT_OPTIONS_WITH_VALUE = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace']);

// Splits a shell command line into simple commands at `&&`, `||`, `;`, `|` and newlines.
const simpleCommands = (command) => command.split(/&&|\|\||[;|\n]/);

// Returns git's subcommand and the words after it, or undefined when the command isn't git.
function parseGit(simpleCommand) {
  const words = simpleCommand.trim().split(/\s+/);
  const gitAt = words.indexOf('git');
  if (gitAt === -1) return undefined;
  let i = gitAt + 1;
  while (i < words.length && words[i].startsWith('-')) {
    i += GIT_OPTIONS_WITH_VALUE.has(words[i]) ? 2 : 1;
  }
  return { subcommand: words[i], args: words.slice(i + 1) };
}

// The branch a push refspec updates on the remote: `HEAD:main` → `main`, `+refs/heads/main` → `main`.
const pushTarget = (refspec) =>
  refspec
    .split(':')
    .at(-1)
    .replace(/^\+/, '')
    .replace(/^refs\/heads\//, '');

function pushesToProtected(args) {
  const [, ...refspecs] = args.filter((arg) => !arg.startsWith('-')); // the first is the remote
  return refspecs.some((refspec) => PROTECTED.includes(pushTarget(refspec)));
}

/** Why the command must be blocked, or undefined to allow it. */
export function blockReason(command, currentBranch) {
  for (const simpleCommand of simpleCommands(command)) {
    const git = parseGit(simpleCommand);
    if (git?.subcommand === 'push' && pushesToProtected(git.args)) {
      return 'Pushing to main is not allowed.';
    }
    if (
      (git?.subcommand === 'commit' || git?.subcommand === 'push') &&
      PROTECTED.includes(currentBranch)
    ) {
      return 'You are on main: committing or pushing here is not allowed.';
    }
  }
  return undefined;
}
