const prompt = require('prompt');
const path = require('path');
const _ = require('lodash');
const fs = require("fs");
const {
    fonts,
    isJson
} = require('./common.js');
const {
    resolveI18n
} = require('./i18n.js');


const debugging = false;

// if adding a new required here:
// update it in local-config.sample.json as well
const requiredMain = [
    'switches.load_generic_bash',
    'switches.load_ntnx_bash',
    'switches.load_devvm_bash'
];

const file_path = __filename;
config_path = file_path.replace('app_util/configuration-util.js', 'local-config.json');
config_path_sample = file_path.replace('app_util/configuration-util.js', 'local-config.sample.json');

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

if (!fs.existsSync(config_path)) {
    console.log(`User configurations not found at ${config_path}`);
    terminate();
}

if (!fs.existsSync(config_path_sample)) {
    console.log(`Base configurations not found at ${config_path_sample}`);
    terminate();
}

let config = {};
try {
    config = require(config_path);
} catch {
    console.log(`User configurations at ${config_path} is invalid`);
    terminate();
}

let config_sample = {};
try {
    config_sample = require(config_path_sample);
} catch {
    console.log(`Schema configurations at ${config_path_sample} is invalid`);
    terminate();
}

if (!isJson(config)) {
    console.log(`User configurations at ${config_path} is invalid`);
    terminate();
}
if (!isJson(config_sample)) {
    console.log(`User configurations at ${config_path_sample} is invalid`);
    terminate();
}

function _attributeListsToI18n(attributes) {
    const i18nAttributrs = [];
    attributes.forEach(attribute => {
        i18nAttributrs.push(` ${resolveI18n(attribute)}`);
    });
    return i18nAttributrs.join(', ');
}

function testRequiredFields(jsonData, terminateAction = true, silent = false) {
    let validationObject = {
        isValid: true,
        inValidAttributes: []
    };
    const isNotNullEmpty = (attributes) => {
        let isValid = true;
        let inValidAttributes = [];
        attributes.forEach(attribute => {
            let value = _.get(jsonData, attribute, null);
            value = (value === "") ? null : value;
            if (value === null) {
                isValid = false;
                inValidAttributes.push(attribute);
            }
        });

        if (!isValid) {
            if (terminateAction) {
                if (!silent) {
                    console.log(`\n Test Failed: Some required fields are missing: ${_attributeListsToI18n(inValidAttributes)}`);
                }
                terminate();
            } else {
                if (!silent) {
                    inValidAttributes.forEach(attribute => {
                        console.log(` ${resolveI18n(attribute)}`);
                    });

                    console.log(fonts.text(`\n These required fields are missing: ${_attributeListsToI18n(inValidAttributes)}`));
                }
            }
        }
        return { isValid, inValidAttributes };
    }

    validationObject = isNotNullEmpty(requiredMain);
    if (!validationObject.isValid) {
        return validationObject;
    }

    const isNTNXBashEnabled = _.get(config, 'switches.load_ntnx_bash');
    const isDEVVMBashEnabled = _.get(config, 'switches.load_devvm_bash');
    let requiredFields = [];
    const requiredFieldsDevVM = [
        'nvpn.username',
        'nvpn.password',
        'nvpn.openconnect_path',
        'devvm.ip',
        'devvm.username'
    ];
    const requiredFieldsNTNX = [
        'nvpn.username',
        'nvpn.password',
        'nvpn.openconnect_path',
        'gerrit.username',
        'gerrit.password'
    ];
    if (isDEVVMBashEnabled) {
        const temp = requiredFields.concat(requiredFieldsDevVM);
        requiredFields = _.union(temp);
    }
    if (isNTNXBashEnabled) {
        const temp = requiredFields.concat(requiredFieldsNTNX);
        requiredFields = _.union(temp);
    }
    debuggingConsoles(`Required fields:`, requiredFields);
    validationObject = isNotNullEmpty(requiredFields);
    return validationObject;
}

function _showReasons(reasons = [], silent = false) {
    if (!silent) {
        console.log(fonts.text(` Reasons for failure:`));
        reasons.forEach((reason, index) => {
            console.log(` ${index + 1}. ${reason}`);
        });
    }
}

function updateLocalConfig(silent = false) {
    const accumulatedReasons = [];
    terminateWithStatus = (reasons) => {
        if (!silent) {
            terminate();
        }
        const response = (reasons.length > 0) ? 'Update failed' : 'Updated';
        console.log(response);
        process.exit();
    };
    // Cleanup switches from local-config.json
    // if the switches don't exist in local-config.sample.json
    let config_switches = {};
    try {
        config_switches = Object.entries(config.switches);
    } catch {
        accumulatedReasons.push(`Switches not found in configurations at ${config_path} is invalid`);
        _showReasons(accumulatedReasons, silent);
        terminateWithStatus(accumulatedReasons);
    }
    let config_sample_switches = {};
    try {
        config_sample_switches = Object.entries(config_sample.switches);
    } catch {
        accumulatedReasons.push(`Switches not found in configurations schema at ${config_path_sample} is invalid`);
        _showReasons(accumulatedReasons, silent);
        terminateWithStatus(accumulatedReasons);
    }

    const matching_switches = {};
    config_switches.forEach((lswitch) => {
        config_sample_switches.forEach((sswitch) => {
            if (lswitch[0] === sswitch[0]) {
                matching_switches[lswitch[0]] = lswitch[1];
            }
        });
    });
    config.switches = matching_switches;

    // merge local and sample jsons for any new keys added
    const commitLocalConfigJSON = _.merge(config_sample, config);
    if (!isJson(commitLocalConfigJSON)) {
        accumulatedReasons.push(`Configurations generated by the update process, seems to be invalid.`);
        try {
            debuggingConsoles(`commitLocalConfigJSON:`, commitLocalConfigJSON);
        } catch { }
        _showReasons(accumulatedReasons, silent);
        terminateWithStatus(accumulatedReasons);
    }
    // delete commitLocalConfigJSON.nvpn;
    const { isValid, inValidAttributes } = testRequiredFields(commitLocalConfigJSON, false, true);
    if (!isValid) {
        accumulatedReasons.push(`Local configurations commit JSON populated by the update process has some missing fields: ${_attributeListsToI18n(inValidAttributes)}`);
        try {
            debuggingConsoles(`commitLocalConfigJSON:`, commitLocalConfigJSON);
        } catch { }
        _showReasons(accumulatedReasons, silent);
        terminateWithStatus(accumulatedReasons);
    }

    let jsonString = JSON.stringify(commitLocalConfigJSON, null, 2);

    // Sanitize true and false booleans
    jsonString = jsonString.replace('"true"', true);
    jsonString = jsonString.replace('"false"', false);

    if (!isJson(jsonString)) {
        accumulatedReasons.push(`Local configurations commit string populated by the update process, seems to be invalid.`);
        _showReasons(accumulatedReasons, silent);
        terminateWithStatus(accumulatedReasons);
    }

    fs.writeFile(config_path, jsonString, (err) => {
        if (err) {
            accumulatedReasons.push(`Failed to write configurations at: ${config_path}`);
            _showReasons(accumulatedReasons, silent);
            terminateWithStatus(accumulatedReasons);
        };
        const response = (accumulatedReasons.length > 0) ? 'Update failed' : 'Updated';
        console.log(response);
        debuggingConsoles(`commitLocalConfigJSON:`, commitLocalConfigJSON);
    });
}

function configResolver(silent = false) {
    const { isValid, inValidAttributes } = testRequiredFields(config, false);
    if (!isValid) {
        const properties = [];
        inValidAttributes.forEach(attribute => {
            properties.push(
                {
                    description: resolveI18n(attribute),
                    name: attribute,
                    required: true,
                    warning: `Required ${resolveI18n(attribute)}`
                }
            );
        })

        console.log(fonts.text('\n Initialising Config Resolver...\n'));
        prompt.start();
        prompt.get(properties, (err, result) => {
            if (err) {
                console.log(`\n\nAborted\n\n`);
                process.exit()
            }
            inValidAttributes.forEach(attribute => {
                config = _.set(config, attribute, result[attribute]);
            });

            // Sanitize true and false booleans
            let jsonString = JSON.stringify(config, null, 2);
            jsonString = jsonString.replace('"true"', true);
            jsonString = jsonString.replace('"false"', false);

            if (!isJson(jsonString)) {
                console.log(`Local configurations commit string populated by the resolver process, seems to be invalid.`);
                terminate();
            }
            testRequiredFields(config);
            fs.writeFile(config_path, jsonString, (err) => {
                if (err) throw err;
                console.log('verified');
                debuggingConsoles(`resolvedLocalConfigJSON:`, config);
            });
        });
    } else {
        if (!silent) {
            console.log('Local config verified. Nothing to resolve.');
        }
    }
}

function validationStatus() {
    const { isValid } = testRequiredFields(config, false);
    console.log(isValid ? 'Verified' : 'Needs Resolution');
}

(function arg_parser() {
    const largs = process.argv.slice(2);
    const nargs = largs.length;
    const valid_inputs = [
        'update',
        'update_silent',
        'config',
        'config_silent',
        'validate'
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
            updateLocalConfig();
            break;
        case valid_inputs[1]:
            updateLocalConfig(true);
            break;
        case valid_inputs[2]:
            configResolver();
            break;
        case valid_inputs[3]:
            configResolver(true);
            break;
        case valid_inputs[4]:
            validationStatus();
            break;
        default:
            console.log(`Invalid command.\n\nTry these:\n ${valid_inputs.join("\n ")}\n\n`);
            return;
            break;
    }
})(1);