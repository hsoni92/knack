const path = require('path');
const fs = require("fs");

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

function mask_output(input){
//   l=[]
//   l=["*" if (input.index(i)>2 and input.index(i)<(len(input)-2)) else i for i in input ]
//   return("".join(l))
}

const file_path = __filename;
config_path = file_path.replace('app_util/nvpn-util.js', 'local-config.json')

if (!fs.existsSync(config_path)) {
    console.log(`Config file not found at ${config_path}`);
    process.exit()
}

const config = require(config_path);
const config_data = config['nvpn'];
// console.log(config['nvpn']);



// // Set these variables
// // ===================
const username = config_data['username']
const password = config_data['password']
const current_gateway = gateways[config_data['gateway_index']]
const openconnect_path = config_data['openconnect_path']
const isAuthAppOkta = config_data['isAuthAppOkta']
// // ===================

// challenge_code = raw_input('Challenge code{ ')

// isdir = os.path.isdir(path)
// if not isdir{
//   print "OpenConnect Directory Not Found{ %s" % path
//   sys.exit()
// cmd = 'sudo %s/openconnect --protocol=gp  gp.nutanix.com' % path

// print 'Nutanix Gateway Options{\n'
// gateway_indexes = []
// selected_gateway = []
// index_count = 0
// for gateway in gateways{
//   gateway_indexes.append(index_count)
//   if (index_count == config_data['gateway_index']){
//     selected_gateway.append('Yes')
//   else{
//     selected_gateway.append('')
//   index_count = index_count + 1
// gw_tuples = []
// for index in gateway_indexes{
//   gw_tuples.append([
//     gateways[index],
//     gateway_indexes[index],
//     selected_gateway[index]])
// print(tabulate(gw_tuples,['Gateway', 'Index', 'Selected']))

// processes = []
// try{
//   p = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, shell=True)

//   // sequence of inputs
//   if isAuthAppOkta{
//     input_sequence = ['yes', username, password, current_gateway, 'yes', password, '1', challenge_code]
//   else{
//     input_sequence = ['yes', username, password, current_gateway, 'yes', password, challenge_code]

//   print "\n\n"
//   print(tabulate([[username, mask_output(password), current_gateway, challenge_code]],['User', 'Password', 'Gateway', 'Challenge Code']))

//   index = 1
//   print "\nAuto Input Sequence{"
//   for inp in input_sequence{
//     p.stdin.write(inp+'\n')
//     if ((index == 3) or (index == 6)){
//       print "[%s] %s" % (index, mask_output(inp))
//     else{
//       print "[%s] %s" % (index, inp)
//     index = index + 1
//   p.wait()
//   print "\n\nVPN Process{\n"
// except KeyboardInterrupt{
//   print "VPN Closed"
// except Exception as e{
//   print "Error{ %s" % e
//   p.terminate()
//   os.system('spd-say "VPN, Disconnected"')
//   print "VPN Disconnected"
