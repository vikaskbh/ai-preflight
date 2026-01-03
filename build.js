/**
 * Build script to generate CommonJS version
 */
import { readFileSync, writeFileSync } from 'fs';

const esmCode = readFileSync('./index.js', 'utf8');

// Convert ESM to CommonJS
const cjsCode = esmCode
  .replace(/export\s+function\s+(\w+)/g, 'function $1')
  .replace(/export\s+\{/g, 'module.exports = {')
  .replace(/^(\s*)export\s+/gm, '$1')
  + '\n\nmodule.exports = { normalizePrompt, estimateTokens, detectPromptRisks, runPreflight };';

writeFileSync('./index.cjs', cjsCode, 'utf8');
console.log('✓ Built index.cjs');

