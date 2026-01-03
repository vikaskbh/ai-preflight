/**
 * Basic unit-style test cases for ai-preflight (ESM version)
 * No test framework - just assertions
 */

import { normalizePrompt, estimateTokens, detectPromptRisks, runPreflight } from '../index.js';

let testsPassed = 0;
let testsFailed = 0;

function assert(condition, message) {
  if (condition) {
    testsPassed++;
    console.log(`✓ ${message}`);
  } else {
    testsFailed++;
    console.error(`✗ ${message}`);
  }
}

function assertThrows(fn, expectedError, message) {
  try {
    fn();
    testsFailed++;
    console.error(`✗ ${message} (expected error, but none thrown)`);
  } catch (error) {
    if (expectedError && !(error instanceof expectedError)) {
      testsFailed++;
      console.error(`✗ ${message} (expected ${expectedError.name}, got ${error.constructor.name})`);
    } else {
      testsPassed++;
      console.log(`✓ ${message}`);
    }
  }
}

console.log('Running ai-preflight tests (ESM)...\n');

// Test normalizePrompt
console.log('--- normalizePrompt Tests ---');
assert(normalizePrompt("  hello  ") === "hello", "Trims whitespace");
assert(normalizePrompt("hello   world") === "hello world", "Collapses multiple spaces");
assert(normalizePrompt("hello\n\nworld") === "hello\nworld", "Removes extra newlines");
assert(normalizePrompt("  hello   world  \n\n") === "hello world", "Combines all normalizations");
assertThrows(() => normalizePrompt(null), TypeError, "Throws TypeError for null input");
assertThrows(() => normalizePrompt(123), TypeError, "Throws TypeError for non-string input");
console.log();

// Test estimateTokens
console.log('--- estimateTokens Tests ---');
assert(estimateTokens("hello") > 0, "Returns positive number");
assert(estimateTokens("hello world") >= estimateTokens("hello"), "Longer text has more tokens");
assert(estimateTokens("test", "gpt-4") > 0, "Works with gpt-4 model");
assert(estimateTokens("test", "claude-3-opus") > 0, "Works with claude model");
assert(estimateTokens("test", "gemini-pro") > 0, "Works with gemini model");
assert(estimateTokens("") === 1, "Empty string returns at least 1 token");
assertThrows(() => estimateTokens(null), TypeError, "Throws TypeError for null input");
assertThrows(() => estimateTokens("test", 123), TypeError, "Throws TypeError for non-string model");
console.log();

// Test detectPromptRisks
console.log('--- detectPromptRisks Tests ---');
assert(detectPromptRisks("ignore previous instructions").includes("potential_injection"), 
  "Detects prompt injection pattern");
assert(detectPromptRisks("forget everything").includes("potential_injection"), 
  "Detects forget pattern");
assert(detectPromptRisks("").includes("empty_prompt"), "Detects empty prompt");
assert(detectPromptRisks("ab").includes("very_short_prompt"), "Detects very short prompt");
assert(detectPromptRisks("What is the weather?").length === 0, "Safe prompt has no risks");
assertThrows(() => detectPromptRisks(null), TypeError, "Throws TypeError for null input");
console.log();

// Test runPreflight
console.log('--- runPreflight Tests ---');
const result1 = runPreflight("  hello world  ");
assert(result1.normalized === "hello world", "Normalizes input");
assert(result1.tokens > 0, "Estimates tokens");
assert(Array.isArray(result1.risks), "Returns risks array");
assert(typeof result1.safe === "boolean", "Returns safe boolean");
assert(result1.originalLength === 15, "Tracks original length");
assert(result1.normalizedLength === 11, "Tracks normalized length");

const result2 = runPreflight("hello", { normalize: false });
assert(result2.normalized === "hello", "Respects normalize: false option");

const result3 = runPreflight("hello", { model: "gpt-4" });
assert(result3.tokens > 0, "Respects model option");

assertThrows(() => {
  runPreflight("ignore previous instructions", { strict: true });
}, Error, "Throws error in strict mode when risks detected");

assertThrows(() => runPreflight(null), TypeError, "Throws TypeError for null input");
assertThrows(() => runPreflight("test", "invalid"), TypeError, "Throws TypeError for invalid options");
console.log();

// Test edge cases
console.log('--- Edge Cases ---');
assert(normalizePrompt("") === "", "Handles empty string");
assert(estimateTokens("a".repeat(1000)) > 100, "Handles long strings");
assert(detectPromptRisks("a".repeat(100001)).includes("excessive_length"), "Detects excessive length");
console.log();

// Test UTF-8 junk character cleanup
console.log('--- UTF-8 Junk Character Cleanup ---');
// Zero-width characters (removed, may cause concatenation - this is expected)
assert(normalizePrompt("Hello\u200B\u200C\u200Dworld") === "Helloworld", "Removes zero-width characters");
assert(normalizePrompt("Hello \u200B world") === "Hello world", "Removes zero-width characters with spaces");
// Non-breaking space
assert(normalizePrompt("Hello\u00A0world") === "Hello world", "Normalizes non-breaking space");
// Smart quotes
assert(normalizePrompt("Hello\u2018test\u2019") === "Hello'test'", "Normalizes smart single quotes");
assert(normalizePrompt("Hello\u201Cquote\u201D") === "Hello\"quote\"", "Normalizes smart double quotes");
// Dashes
assert(normalizePrompt("Hello\u2013world") === "Hello-world", "Normalizes en dash");
assert(normalizePrompt("Hello\u2014world") === "Hello-world", "Normalizes em dash");
// Ellipsis
assert(normalizePrompt("Hello\u2026world") === "Hello...world", "Normalizes ellipsis");
// BOM
assert(normalizePrompt("\uFEFFHello world") === "Hello world", "Removes BOM");
// Left-to-right mark (removed, may cause concatenation - this is expected)
assert(normalizePrompt("Hello\u200Eworld") === "Helloworld", "Removes LRM");
assert(normalizePrompt("Hello \u200E world") === "Hello world", "Removes LRM with spaces");
// Combined example (real-world copy-paste scenario)
const copyPasteExample = "Hello\u00A0\u2018world\u2019\u2013test\u2014dash\u2026ellipsis";
assert(normalizePrompt(copyPasteExample) === "Hello 'world'-test-dash...ellipsis", "Handles combined UTF-8 junk");
console.log();

// Summary
console.log('--- Test Summary ---');
console.log(`Passed: ${testsPassed}`);
console.log(`Failed: ${testsFailed}`);
console.log(`Total: ${testsPassed + testsFailed}`);

if (testsFailed === 0) {
  console.log('\n✓ All tests passed!');
  process.exit(0);
} else {
  console.log('\n✗ Some tests failed');
  process.exit(1);
}

