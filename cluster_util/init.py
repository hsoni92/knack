#!/usr/bin/python
# shell dependencies
# sudo apt-get install python-tk
# sudo apt-get install python3-tk
import sqlite3
import sys
from tabulate import tabulate
import os

file_path = os.path.realpath(__file__)
db_path = file_path.replace('init.py', 'clusters.db')
# print db_path

conn = sqlite3.connect(db_path)
cursor = conn.cursor()

#Create table: CLUSTERS if not present
conn.execute('''create table if not exists CLUSTERS
  (IP CHAR(50) PRIMARY KEY NOT NULL,
  OWNER CHAR(50) NOT NULL,
  TYPE CHAR(50),
  DESCRIPTION CHAR(50));''')

def param_validation(param,narg_expected,error_detail):
  # dont consider empty element as param input
  while("" in param) :
    param.remove("")
  if (narg_expected != len(param)):
    print error_detail
    sys.exit()
  return param

def show_all_cluster():
  cursor = conn.execute("SELECT IP, OWNER, TYPE, DESCRIPTION from CLUSTERS")
  table = []
  for row in cursor:
    table.append([row[0],row[1],row[2],row[3],"https://{0}:9440/".format(row[0])])
  print("\n")
  print(tabulate(table, headers=["IP","OWNER","TYPE","TAG", "URL"]))
  print("\n")

def show_cluster(IP):
  cursor = conn.execute("SELECT IP, OWNER, TYPE, DESCRIPTION from CLUSTERS WHERE IP='{0}'".format(IP))
  table = []
  for row in cursor:
    table.append([row[0],row[1],row[2],row[3]])
  print(tabulate(table, headers=["IP","OWNER","TYPE","DESCRIPTION"]))
  print("\n")

def warn_multiple_cluster_ip_by_desc(param):
  param_list = param_validation(param,1,'Expected Params: (DESCRIPTION): 1, Passed: %s' % len(param))
  DESCRIPTION = param_list[0]

  cursor = conn.execute("SELECT COUNT(*) from CLUSTERS WHERE DESCRIPTION LIKE '%{0}%'".format(DESCRIPTION))
  for row in cursor:
    num_rows = row[0]
  if num_rows > 1:
    cursor = conn.execute("SELECT IP from CLUSTERS WHERE DESCRIPTION LIKE '%{0}%'".format(DESCRIPTION))
    ips = []
    for row in cursor:
      ips.append(row[0])
    print("\nWARNING: Multiples Cluster IPs found for Description: %s.\n\nConflicting IPs List: %s\n\nUsing First (%s).\n" % (DESCRIPTION, ips, ips[0]))
  elif num_rows == 0:
    print("\nNo IPs were found for Description: %s\n" % DESCRIPTION)
    print("Recheck Here:")
    show_all_cluster()

def get_cluster_ip_by_desc(param):
  param_list = param_validation(param,1,'Expected Params: (DESCRIPTION): 1, Passed: %s' % len(param))
  DESCRIPTION = param_list[0]
  sql = "SELECT IP from CLUSTERS WHERE DESCRIPTION LIKE '%{0}%'".format(DESCRIPTION)
  cursor = conn.execute(sql)
  for row in cursor:
    print row[0]
    return

def delete_cluster(param):
  param_list = param_validation(param,1,'Expected Params: (IP): 1, Passed: %s' % len(param))
  IP = param_list[0]

  if (IP == ""):
    print "Denied: IP cannot be blank"
    sys.exit()

  sql = "DELETE FROM CLUSTERS WHERE IP='{0}'".format(IP)
  cur = conn.cursor()
  cur.execute(sql)
  conn.commit()

def add_cluster(param_list):
  # dont consider empty element as param input
  while("" in param_list):
    param_list.remove("")
  param_list = param_validation(param_list,4,'Expected Params: (IP, Owner, Cluster Type, Description): 4, Passed: %s' % len(param_list))
  IP = param_list[0]
  OWNER = param_list[1]
  TYPE = param_list[2]
  DESCRIPTION = param_list[3]

  query = "INSERT INTO CLUSTERS (IP, OWNER, TYPE, DESCRIPTION) VALUES ('{0}','{1}','{2}','{3}')".format(IP,OWNER,TYPE,DESCRIPTION)
  try:
    cursor.execute(query)
    conn.commit()
    print "\nAdded Cluster Detail:\n"
    show_cluster(IP)
    return True, "Successfully Added %s" % IP
  except sqlite3.Error as e:
    print("\nDatabase Error: %s\n" % e)
    return False, "\nDatabase Error: %s\n" % e

def arg_parser():
  nargs = len(sys.argv)
  largs = sys.argv
  valid_inputs = [
    'all',
    'get_ip_warn',
    'get_ip',
    'add',
    'delete'
  ]
  if (nargs < 2):
    print "No Inputs given. Try below commands: %s" % valid_inputs
    sys.exit()
  command = largs[1]
  params = largs[2:]
  # print ('command received:%s' % command)
  # print ('params received:%s' % params)
  if command == valid_inputs[0]:
    show_all_cluster()
  elif command == valid_inputs[1]:
    # Example: anc-mcp
    warn_multiple_cluster_ip_by_desc(params)
  elif command == valid_inputs[2]:
    # Example: anc-mcp
    get_cluster_ip_by_desc(params)
  elif command == valid_inputs[3]:
    # Example: '10.5.3.48','Himanshu Soni','PC','DESC something'
    parsed_params=params[0].split("|")
    add_cluster(parsed_params)
  elif command == valid_inputs[4]:
    # Example: 10.5.4.3
    delete_cluster(params)
  else:
    print "Unknown Command: `%s`" % command
    print "Try these commands: %s" % valid_inputs
    sys.exit()

arg_parser()

conn.close()

