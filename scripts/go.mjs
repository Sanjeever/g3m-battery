import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../', import.meta.url));
const [command, ...args] = process.argv.slice(2);
const target = './cmd/g3m-battery';
switch (command) {
  case 'dev':
    execFileSync('go', ['run', '-tags', 'production', target], { cwd, stdio: 'inherit' });
    break;
  case 'build':
    execFileSync(
      'go',
      [
        'build',
        '-tags',
        'production',
        '-trimpath',
        '-ldflags=-H=windowsgui',
        '-o',
        args[0] ?? 'g3m-battery.exe',
        target,
      ],
      { cwd, stdio: 'inherit' },
    );
    break;
  case 'check':
  case 'fmt': {
    const files = execFileSync(
      'gofmt',
      [command === 'fmt' ? '-w' : '-l', 'cmd', 'frontend/assets.go'],
      { cwd, encoding: 'utf8' },
    );
    if (files.trim()) {
      console.error('Run pnpm fmt to format these files:\n' + files);
      process.exitCode = 1;
    }
    break;
  }
  default:
    throw new Error('Unknown Go command: ' + command);
}
