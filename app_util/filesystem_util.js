const fs = require('fs');
const path = require('path');
const wcmatch = require('wildcard-match');

function searchFiles(rootPath, fileNamePattern, maxDepth = Infinity) {
  const matchingFilePaths = [];

  function searchInDir(dirPath, depth) {
    if (dirPath.includes('.git')) {
      return [];
    }
    if (depth > maxDepth) {
      return;
    }

    const files = fs.readdirSync(dirPath);

    for (const file of files) {
      const filePath = path.join(dirPath, file);
      const stats = fs.lstatSync(filePath);

      if (stats.isDirectory()) {
        searchInDir(filePath, depth + 1);
      } else if (stats.isFile()) {
        const isMatch = wcmatch(fileNamePattern)
        if (isMatch(file)) {
          matchingFilePaths.push(filePath);
        }
      }
    }
  }

  searchInDir(rootPath, 0);

  return matchingFilePaths;
}

// Command-line arguments
const rootPath = process.argv[2];
const fileNamePattern = process.argv[3];
const maxDepth = parseInt(process.argv[4]) || Infinity;

if (!rootPath || !fileNamePattern) {
  console.error('Please provide root path and file name pattern as command-line arguments.');
  process.exit(1);
}

console.log(`Searching for files with name matching pattern "${fileNamePattern}" in "${rootPath}" up to depth ${maxDepth}...`);
const matchingFilePaths = searchFiles(rootPath, fileNamePattern, maxDepth);
console.log('Matching File Paths:', matchingFilePaths);
