import prompt from 'prompt';
import { readlineInstance } from './common.js';
import { get, isNil, extend, isEqual } from 'lodash-es';
import { parseJSON, isValidJSON, ensureEmailSuffix } from './common.js';
import fs from 'fs';
import { login, createUser, updateUser } from './firebase.js';
import { fileURLToPath } from 'url';

// Get current file path
const __filename = fileURLToPath(import.meta.url);
const config_path = __filename.replace('app_util/configuration-util.js', 'local-config.json');

const askQuestion = (question) => {
  return new Promise((resolve) => {
    readlineInstance.question(question, (answer) => {
      resolve(answer.trim());
    });
  });
};

function terminate(silent = false) {
    if (!silent) {
        console.log('\n\n Configuration aborted.\n\n');
    }
    process.exit();
}

const initUserConfig = async () => {
    prompt.start();
    console.log('Login to initialise configuration:');
    let username = '';
    while (!username) {
        username = (await askQuestion('Username: ')).trim();
        if (!username) {
            console.log('Name cannot be empty. Please try again.');
        }
    }
    let password = '';
    while (!password) {
        password = (await askQuestion('Username: ')).trim();
        if (!password) {
            console.log('Name cannot be empty. Please try again.');
        }
    }
    const userEmail = ensureEmailSuffix(username);
    const user = await login(userEmail, password);
    if (isNil(user)) {
        console.error('Login failed');
        terminate();
    }
    const data = get(user, 'userData', {});
    extend(data, {
        auth: { username, password } });
    await fs.promises.writeFile(config_path, JSON.stringify(data, null, 2));

    if (!fs.existsSync(config_path)) {
        console.error(`User configurations not found at ${config_path}`);
        terminate();
    } else {
        console.log(`\nSuccessfully logged in as: ${userEmail}\n`);
    }
}

const autoInitUserConfig = async () => {
    prompt.start();
    let username = null;
    let password = null;
    if (fs.existsSync(config_path)) {
        const configRaw = fs.readFileSync(config_path, 'utf-8');
        const configJSON = JSON.parse(configRaw);
        username = get(configJSON, 'auth.username');
        password = get(configJSON, 'auth.password');
    } else {
        const userObject = await prompt.get(['username', 'password']);
        username = userObject.username;
        password = userObject.password;
    }
    const userEmail = ensureEmailSuffix(username);
    const user = await login(userEmail, password);
    if (isNil(user)) {
        console.error(' Login failed');
        terminate();
    }
    const data = get(user, 'userData', {});
    extend(data, {
        auth: { username, password } });
    await fs.promises.writeFile(config_path, JSON.stringify(data, null, 2));

    if (!fs.existsSync(config_path)) {
        console.error(` Failed to initialize user configuration for ${userEmail}`);
        terminate();
    } else {
        console.log(` Autologin: ${userEmail}\n`);
    }
}

const createNewUser = async () => {
    const schema = {
        properties: {
            username: {
                description: 'Username',
                required: true
            },
            password: {
                description: 'Password',
                hidden: true,
                replace: '*',
                required: true
            }
        }
    };
    prompt.start();
    const {username, password} = await prompt.get(schema);
    const userEmail = ensureEmailSuffix(username);
    await createUser(userEmail, password);
    const user = await login(userEmail, password);
    if (isNil(user)) {
        console.error('Login failed');
        terminate();
    } else {
        console.error('User created successfully');
        console.log(get(user, 'userData', {}));
    }
}
const updateExistingUser = async () => {
    const schema = {
        properties: {
            username: {
                description: 'Username',
                required: true
            },
            password: {
                description: 'Password',
                hidden: true,
                replace: '*',
                required: true
            },
            data: {
                description: 'Confguration (JSON)',
                required: false
            }
        }
    };
    let isSuccess = false;
    prompt.start();
    const {username, password, data} = await prompt.get(schema);
    const userEmail = ensureEmailSuffix(username);
    if (!isValidJSON(data)) {
        console.error('Invalid Json data object');
        terminate();
    }
    const parsedData = parseJSON(data);
    isSuccess = await updateUser(userEmail, password, parsedData);
    if (isSuccess) {
        const user = await login(userEmail, password);
        const userData = get(user, 'userData', {});
        isSuccess = isEqual(parsedData, userData);
    }
    if (!isSuccess) {
        console.error('Update failed');
        terminate();
    } else {
        console.error('User updated successfully');
        console.log(userEmail, data);
    }
}

const getUser = async () => {
    const schema = {
        properties: {
            username: {
                description: 'Username',
                required: true
            },
            password: {
                description: 'Password',
                hidden: true,
                replace: '*',
                required: true
            }
        }
    };
    prompt.start();
    const { username, password } = await prompt.get(schema);
    const userEmail = ensureEmailSuffix(username);
    try {
        const user = await login(userEmail, password);
        if (isNil(user)) {
            throw('Login error');
        }
        const userData = get(user, 'userData', {});
        console.log('username:', userEmail);
        console.log('data:', JSON.stringify(userData), '\n');
    } catch (err) {
        console.error(`User not found, ${userEmail}`);
    }
}

(function arg_parser() {
    const largs = process.argv.slice(2);
    const nargs = largs.length;
    const valid_inputs = [
        'create',
        'login',
        'autologin',
        'update',
        'get',
    ];
    const validInputStr = valid_inputs.join("\n");
    if (nargs === 0) {
        console.log(`No command given.\n\nTry these commands:\n\n${validInputStr}\n\n`);
        return;
    };
    const command = largs[0];
    largs.shift();
    const params = largs;

    switch (command) {
        case valid_inputs[0]:
            createNewUser();
            break;
        case valid_inputs[1]:
            initUserConfig();
            break;
        case valid_inputs[2]:
            autoInitUserConfig();
            break;
        case valid_inputs[3]:
            updateExistingUser();
            break;
        case valid_inputs[4]:
            getUser();
            break;
        default:
            console.log(`Invalid command.\n\nTry these:\n ${valid_inputs.join("\n ")}\n\n`);
            return;
    }
})(1);