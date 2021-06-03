#!/usr/bin/env python
import subprocess
import time
import sys
import os
from tabulate import tabulate
# this_file_path = os.path.realpath(__file__)

# Get paths from args
prismui_path = sys.argv[1]
react_path = sys.argv[2]

def listDirectories(path):
  dirs = os.listdir(path)
  # c_time = os.path.getmtime(path)
  # local_time = time.ctime(c_time)
  return dirs

def union(lst1, lst2):
  final_list = list(set(lst1) | set(lst2))
  return final_list

# List of directories in PrismUI and React Workdir
prismui_dirs = listDirectories(prismui_path)
react_dirs = listDirectories(react_path)
all_tickets = union(prismui_dirs, react_dirs)

class bcolors:
  HEADER = '\033[95m'
  OKBLUE = '\033[94m'
  OKGREEN = '\033[92m'
  WARNING = '\033[93m'
  FAIL = '\033[91m'
  ENDC = '\033[0m'
  BOLD = '\033[1m'
  UNDERLINE = '\033[4m'

index = 0
table = []
for ticket in all_tickets:
  inPrismui = (bcolors.FAIL + u'\u2717'  + bcolors.ENDC)
  inReact = (bcolors.FAIL + u'\u2717'  + bcolors.ENDC)
  if ticket in prismui_dirs:
    inPrismui = (bcolors.OKGREEN + u'\u2713' + bcolors.ENDC)
  if ticket in react_dirs:
    inReact = (bcolors.OKGREEN + u'\u2713' + bcolors.ENDC)
  table.append([(index + 1), ticket, inPrismui, inReact, 'NA'])
  index = index + 1

print(tabulate(table,['#', 'Ticket', 'PrismUI', 'ReactApp', 'Created']))

