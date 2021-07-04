const prompt = require('prompt');
const path = require('path');
const fs = require("fs");
const child_process = require('child_process');
const {
  tableRender,
  fonts
} = require('./common.js');

const columnsLayout = {
  columns: [
    {
      width: 5,
      alignment: 'left'
    },
    {
      width: 20,
      alignment: 'left'
    }
  ]
};

const columnsLayoutUser = {
  columns: [
    {
      width: 20,
      alignment: 'left'
    },
    {
      width: 20,
      alignment: 'left'
    },
    {
      width: 20,
      alignment: 'left'
    },
    {
      width: 20,
      alignment: 'left'
    }
  ]
};

const gateways = [
  // 0
  'Tokyo (ST)',
  // 1
  'Tokyo',
  // 2
  'Sydney (ST)',
  // 3
  'Sydney',
  // 4
  'Reno (ST)',
  // 5
  'Reno',
  // 6
  'Phoenix (ST)',
  // 7
  'Phoenix',
  // 8
  'Hoofddorp (ST)',
  // 9
  'Hoofddorp',
  // 10
  'Durham (ST)',
  // 11
  'Durham',
  // 12
  'Bengaluru PTP (ST)',
  // 13
  'Bengaluru PTP']

function mask_output(input) {
  const temp = input.split('');
  let output = '';
  temp.forEach(() => {
    output = output + '*';
  });
  return output;
}

const file_path = __filename;
config_path = file_path.replace('app_util/nvpn-util.js', 'local-config.json')

if (!fs.existsSync(config_path)) {
  console.log(`Config file not found at ${config_path}`);
  process.exit()
}

const config = require(config_path);
const config_data = config['nvpn'];

// // Set these variables
// // ===================
const username = config_data['username']
const password = config_data['password']
const current_gateway = gateways[config_data['gateway_index']]
const openconnect_path = config_data['openconnect_path']
const isAuthAppOkta = config_data['isAuthAppOkta']
// // ===================

const promptText = isAuthAppOkta ? 'Okta Challenge Code' : 'Google Authenticator Challenge Code'
const properties = [
  {
    description: ` ${promptText}`,
    name: 'challenge',
    validator: /[0-9]/,
    type: 'integer',
    required: true,
    warning: 'Challege code must only contain digits'
  }
];

console.log('\n');
prompt.start();
prompt.get(properties, (err, result) => {
  if (err) {
    console.log(`\n\nNVPN Terminated\n\n`);
    process.exit()
  }
  const challengeCode = result.challenge;
  console.log(`Accepted: ${challengeCode}\n`);


  if (!fs.existsSync(openconnect_path)) {
    console.log(`Openconnect installation not found at: ${openconnect_path}`);
    process.exit()
  }

  const gw_tuples = []
  gw_tuples.push(['#', 'Gateway']);
  gateways.forEach((gateway, index) => {
    let gatewayIndexString = index;
    let gatewayString = gateway;
    if (index == config_data['gateway_index']) {
      gatewayIndexString = fonts.text(gatewayIndexString, 'GREEN');
      gatewayString = fonts.text(gatewayString, 'GREEN');
    }
    gw_tuples.push([
      gatewayIndexString,
      gatewayString]);
  });

  tableRender(gw_tuples, columnsLayout, 'Nutanix Gateway Options');

  // sequence of inputs defer from auth
  const input_sequence = (isAuthAppOkta)
    ? ['yes', username, password, current_gateway, 'yes', password, '1', challengeCode]
    : ['yes', username, password, current_gateway, 'yes', password, challengeCode];


  tableRender(
    [['User', 'Password', 'Gateway', 'Challenge Code'], [username, mask_output(password), current_gateway, challengeCode]],
    columnsLayoutUser,
    'VPN User Configuration');

  const cmd = `${openconnect_path}/openconnect`;
  runVPN = async () => {
    const shell = await child_process.spawn("sh", ["-c", `sudo ${cmd} --protocol=gp gp.nutanix.com`], { stdio: ['pipe', process.stdout, process.stderr] });
    shell.stdin.setEncoding('utf-8');
    console.log("\nAuto Input Sequence:")
    input_sequence.forEach((input, index) => {
      shell.stdin.write(input + '\n');
      if ((index == 2) || (index == 5)) {
        console.log(`${index}: ${mask_output(input)}`);
      } else {
        console.log(`${index}: ${input}`);
      }
    });
  };
  runVPN();
});
