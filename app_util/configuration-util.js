const prompt = require('prompt');
const path = require('path');
const { get, isNil } = require('lodash');
const fs = require("fs");
const {
    login,
    createUser
} = require('./firebase.js');


const debugging = false;

// if adding a new required here:
// update it in local-config.sample.json as well

const file_path = __filename;
config_path = file_path.replace('app_util/configuration-util.js', 'local-config.json');

function terminate(silent = false) {
    if (!silent) {
        console.log('\n\n Configuration aborted.\n\n');
    }
    process.exit();
}

function debuggingConsoles(...consoleit) {
    if (debugging) {
        consoleit.forEach(text => {
            console.log(text);
        });
    }
}

const initUserConfig = async () => {
    prompt.start();
    console.log('\n\nLogin to initialise configuration:\n');
    const {username, password} = await prompt.get(['username', 'password']);
    const user = await login(username, password);
    if (isNil(user)) {
        console.error('Login failed');
        terminate();
    }
    const data = get(user, 'userData', {});
    await fs.promises.writeFile(config_path, JSON.stringify(data, null, 2));
    
    if (!fs.existsSync(config_path)) {
        console.log(`User configurations not found at ${config_path}`);
        terminate();
    } else {
        console.log(`\nSuccessfully logged in as: ${username}\n`);
    }
}

const createNewUser = async () => {
    prompt.start();
    console.log('\n\nCreate a new user:\n');
    const {username, password} = await prompt.get(['username', 'password']);
    await createUser(username, password);
    const user = await login(username, password);
    if (isNil(user)) {
        console.error('Login failed');
        terminate();
    } else {
        console.error('User created successfully');
        console.log(get(user, 'userData', {}));
    }
}

(function arg_parser() {
    const largs = process.argv.slice(2);
    const nargs = largs.length;
    const valid_inputs = [
        'create',
        'login'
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
        default:
            console.log(`Invalid command.\n\nTry these:\n ${valid_inputs.join("\n ")}\n\n`);
            return;
    }
})(1);