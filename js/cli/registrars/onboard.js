import prettyjson from 'prettyjson';
import { runOnboard } from '../../onboard/index.js';

export function register(program) {
  program
    .command('onboard')
    .description(
      'GitHub device login, create private knack-appliance repo, write .env, auto-restore if backup exists'
    )
    .option('--no-restore', 'Skip auto-restore even when backup.enc exists')
    .action(async (opts) => {
      try {
        const result = await runOnboard({
          autoRestore: opts.restore !== false,
        });
        console.log(prettyjson.render(result));
      } catch (err) {
        console.error(err.message || err);
        process.exit(1);
      }
    });
}