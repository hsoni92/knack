import prettyjson from 'prettyjson';
import { fonts, tableRender } from '../../common.js';
import {
  initTaskfile,
  listTaskfiles,
  listTasks,
  runTask,
  showTask,
} from '../../managers/taskManager.js';

const renderList = async (opts) => {
  try {
    const { taskfile, tasks } = await listTasks({ taskfile: opts.taskfile });
    if (tasks.length === 0) {
      console.log(fonts.text(`No tasks found in ${taskfile}. Add some to your Taskfile.`, 'YELLOW'));
      return;
    }
    const table = [
      { name: '', description: '', aliases: '' },
      ...tasks.map((task) => ({
        name: task.name,
        description: task.desc,
        aliases: (task.aliases || []).join(', '),
      })),
    ];
    tableRender(table, `Tasks in ${taskfile}`, {
      columns: [
        { width: 24, alignment: 'left' },
        { width: 60, alignment: 'left' },
        { width: 28, alignment: 'left' },
      ],
    });
  } catch (err) {
    console.error(err.message || err);
    process.exit(1);
  }
};

const renderTaskfiles = async () => {
  try {
    const taskfiles = await listTaskfiles();
    if (taskfiles.length === 0) {
      console.log(
        fonts.text(
          'No Taskfiles found. Run `knack task init` to scaffold filesystem/tasks/Taskfile.yml.',
          'YELLOW',
        ),
      );
      return;
    }
    const table = [
      { file: '', path: '' },
      ...taskfiles.map((tf) => ({ file: tf.file, path: tf.path })),
    ];
    tableRender(table, 'Taskfiles (taskfile.dev)', {
      columns: [
        { width: 32, alignment: 'left' },
        { width: 72, alignment: 'left' },
      ],
    });
  } catch (err) {
    console.error(err.message || err);
    process.exit(1);
  }
};

const runAction = async (name, args, opts) => {
  try {
    const result = await runTask({
      taskfile: opts.taskfile,
      name,
      args,
      stdio: 'inherit',
    });
    if (!result.success) process.exit(result.exitCode || 1);
  } catch (err) {
    console.error(err.message || err);
    process.exit(1);
  }
};

const showAction = async (name, opts) => {
  try {
    const detail = await showTask({ taskfile: opts.taskfile, name });
    console.log(detail.summary.trimEnd());
  } catch (err) {
    console.error(err.message || err);
    process.exit(1);
  }
};

const initAction = async (opts) => {
  try {
    const result = await initTaskfile({ taskfile: opts.taskfile, force: Boolean(opts.force) });
    console.log(`${fonts.text('Taskfile', 'CYAN')} ${fonts.text(result.taskfile, 'WHITE')} → ${fonts.text('created', 'GREEN')}`);
    console.log('Run `knack task list` to see the scaffolded tasks.');
  } catch (err) {
    console.error(err.message || err);
    process.exit(1);
  }
};

export function register(program) {
  const cmd = program
    .command('task')
    .description(
      'Run and manage tasks defined in taskfile.dev Taskfiles (filesystem/tasks/). Uses the go-task / taskfile.dev binary only (never Taskwarrior). Install with: brew install go-task',
    );

  cmd
    .command('list')
    .description('List available tasks from a Taskfile')
    .option('-t, --taskfile <file>', 'Taskfile to read (default: filesystem/tasks/Taskfile.yml)')
    .action(renderList);

  cmd
    .command('taskfiles')
    .description('List Taskfiles under filesystem/tasks/')
    .action(renderTaskfiles);

  cmd
    .command('run')
    .description('Run a task defined in a Taskfile (output streams live)')
    .argument('<name>', 'Task name defined in the Taskfile')
    .argument('[args...]', 'Arguments forwarded to the task after --')
    .option('-t, --taskfile <file>', 'Taskfile to use (default: filesystem/tasks/Taskfile.yml)')
    .action(runAction);

  cmd
    .command('show')
    .description('Print a task summary (does not execute the task)')
    .argument('<name>', 'Task name')
    .option('-t, --taskfile <file>', 'Taskfile to read (default: filesystem/tasks/Taskfile.yml)')
    .action(showAction);

  cmd
    .command('init')
    .description('Scaffold a new Taskfile with example tasks')
    .option('-t, --taskfile <file>', 'File to create (default: filesystem/tasks/Taskfile.yml)')
    .option('-f, --force', 'Overwrite an existing Taskfile')
    .action(initAction);
}
