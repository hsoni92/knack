#!/usr/bin/env node
/** Print bash `eval` assignments for Knack brand ANSI colors. */
import { formatBashBrandExports, getTerminalBrand } from '../theme/knack-brand.js';

console.log(formatBashBrandExports(getTerminalBrand()));
