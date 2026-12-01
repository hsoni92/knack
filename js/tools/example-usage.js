#!/usr/bin/env node

import { buildTree, formatTree } from './fs-atlas.js';

// Example 1: Get raw tree with byte sizes
console.log('=== Example 1: Raw tree (bytes) ===\n');
const rawTree = await buildTree('./example-usage.js', 1);
console.log(JSON.stringify(rawTree, null, 2));

// Example 2: Get formatted tree with readable sizes
console.log('\n\n=== Example 2: Formatted tree (readable sizes) ===\n');
const formattedTree = formatTree(rawTree);
console.log(JSON.stringify(formattedTree, null, 2));

// Example 3: Scan a directory
console.log('\n\n=== Example 3: Directory scan ===\n');
const dirTree = await buildTree('.', 2);
const formatted = formatTree(dirTree);

// Now you can work with formatted data programmatically
console.log(`Total size: ${formatted.sizeFormatted}`);
console.log(`Number of items: ${formatted.children.length}`);
console.log('\nTop 5 largest items:');
formatted.children
    .slice(0, 5)
    .forEach(item => {
        console.log(`  ${item.name}: ${item.sizeFormatted}`);
    });

