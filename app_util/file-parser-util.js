const fs = require("fs");


function param_validation(paramArray, inpusExpectedArray) {
    let error = false;
    const expectedStr = inpusExpectedArray.join(', ');
    const nonEmptyParams = [];
    paramArray.forEach(param => {
        if (param !== "") {
            nonEmptyParams.push(paramArray);
        }
    });
    let providedStr = nonEmptyParams.join(', ');
    providedStr = (providedStr === "") ? "None" : providedStr;

    if (nonEmptyParams.length !== inpusExpectedArray.length) {
        error = true;
        console.log(`\n\nInsufficient Inputs:\n\nExpected Args: ${expectedStr}\nProvided: ${providedStr}\n\n`);
    }

    if (error) {
        process.exit();
    }
}

function fileParser(filepath, pattern) {
    const data = fs.readFileSync(filepath, "UTF-8");
    const lines = data.split("\n");
    const results = [];
    lines.forEach(line => {
      if (line.startsWith(`${pattern}`)) {
        results.push(line);
      }
    });
    return results;
}

function parseShellFunctionNames(filepath) {
    const allFunctions = fileParser(filepath, 'function');
    const result = allFunctions.map(item => {
      const temp = item.split(" ")[1];
      return temp.replace('()', '');
    });
    return result;
}

function parseShellFunctionNamesAsString(filepath) {
    const allFunctionsArr = parseShellFunctionNames(filepath);
    console.log(allFunctionsArr.join(" "));
}


function arg_parser() {
    const largs = process.argv.slice(2);
    const nargs = largs.length;
    const valid_inputs = [
        'parse-function-list',
    ];
    const validInputStr = valid_inputs.join("\n");
    if (nargs === 0) {
        console.log(`No command given.\n\nTAvailable Commands:\n\n${validInputStr}\n\n`);
        return;
    };
    command = largs[0];
    largs.shift();
    params = largs;

    switch (command) {
        case valid_inputs[0]:
            // Example: /home/xyz.txt function
            const filePath = params[0] || "";
            param_validation([filePath], ["File Path"]);
            parseShellFunctionNamesAsString(filePath.trim());
            break;
        default:
            console.log(`Unidentified command: '${command}'\n\nAvailable Commands:\n\n${validInputStr}\n\n`);
            return;
    }
}

arg_parser();
