#!/usr/bin/env python
import subprocess
import time
import sys
import os
from tabulate import tabulate
import json

gateways = [
  # 0
  'Tokyo (ST)',
  # 1
  'Tokyo',
  # 2
  'Sydney (ST)',
  # 3
  'Sydney',
  # 4
  'Reno (ST)',
  # 5
  'Reno',
  # 6
  'Phoenix (ST)',
  # 7
  'Phoenix',
  # 8
  'Hoofddorp (ST)',
  # 9
  'Hoofddorp',
  # 10
  'Durham (ST)',
  # 11
  'Durham',
  # 12
  'Bengaluru PTP (ST)',
  # 13
  'Bengaluru PTP']

def mask_output(input):
  l=[]
  l=["*" if (input.index(i)>2 and input.index(i)<(len(input)-2)) else i for i in input ]
  return("".join(l))

file_path = os.path.realpath(__file__)
config_path = file_path.replace('nvpn_util/nvpn_auto.py', 'local-config.json')
# print config_path

isfile = os.path.isfile(config_path)
if not isfile:
  print ("Config file not found: %s" % config_path)
  sys.exit()

with open(config_path) as jsonfile:
  config_data = json.loads(jsonfile.decode('utf8')) 
  # config_data = json.load(f)
  config_data = config_data['nvpn']

# print(config_data)

# Set these variables
# ===================
username = config_data['username']
password = config_data['password']
current_gateway = gateways[config_data['gateway_index']]
path = config_data['openconnect_path']
isAuthAppOkta = config_data['isAuthAppOkta']
# ===================

challenge_code = raw_input('Challenge code: ')

isdir = os.path.isdir(path)
if not isdir:
  print ("OpenConnect Directory Not Found: %s" % path)
  sys.exit()
cmd = 'sudo %s/openconnect --protocol=gp  gp.nutanix.com' % path

print ('Nutanix Gateway Options:\n')
gateway_indexes = []
selected_gateway = []
index_count = 0
for gateway in gateways:
  gateway_indexes.append(index_count)
  if (index_count == config_data['gateway_index']):
    selected_gateway.append('Yes')
  else:
    selected_gateway.append('')
  index_count = index_count + 1
gw_tuples = []
for index in gateway_indexes:
  gw_tuples.append([
    gateways[index],
    gateway_indexes[index],
    selected_gateway[index]])
print(tabulate(gw_tuples,['Gateway', 'Index', 'Selected']))

processes = []
try:
  p = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, shell=True)

  # sequence of inputs
  if isAuthAppOkta:
    input_sequence = ['yes', username, password, current_gateway, 'yes', password, '1', challenge_code]
  else:
    input_sequence = ['yes', username, password, current_gateway, 'yes', password, challenge_code]

  print ("\n\n")
  print(tabulate([[username, mask_output(password), current_gateway, challenge_code]],['User', 'Password', 'Gateway', 'Challenge Code']))

  index = 1
  print ("\nAuto Input Sequence:")
  for inp in input_sequence:
    p.stdin.write(inp+'\n')
    if ((index == 3) or (index == 6)):
      print ("[%s] %s" % (index, mask_output(inp)))
    else:
      print ("[%s] %s" % (index, inp))
    index = index + 1
  p.wait()
  print ("\n\nVPN Process:\n")
except KeyboardInterrupt:
  print ("VPN Closed")
except Exception as e:
  print ("Error: %s" % e)
  p.terminate()
  print ("VPN Disconnected")
