/**
 * AI Preflight - Run safety checks and optimizations before LLM API calls
 * @module ai-preflight
 */

/**
 * Normalizes a prompt string by trimming whitespace, collapsing multiple spaces,
 * removing leading/trailing newlines, and cleaning UTF-8 junk characters from copy-paste.
 * 
 * @param {string} input - The prompt string to normalize
 * @returns {string} Normalized prompt string
 * @throws {TypeError} If input is not a string
 * 
 * @example
 * normalizePrompt("  Hello   world  \n\n")
 * // Returns: "Hello world"
 */
function normalizePrompt(input) {
  if (typeof input !== 'string') {
    throw new TypeError('Input must be a string');
  }
  
  return input
    // Remove zero-width characters (common in copy-paste from web/PDFs)
    .replace(/[\u200B-\u200D\uFEFF]/g, '')  // Zero-width space, non-breaking space, joiner, BOM
    // Remove left-to-right and right-to-left marks
    .replace(/[\u200E\u200F]/g, '')  // LRM, RLM
    // Normalize various Unicode whitespace to regular space
    .replace(/[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g, ' ')  // Non-breaking space, various Unicode spaces
    // Normalize smart quotes to regular quotes
    .replace(/[\u2018\u2019]/g, "'")  // Left/right single quotation mark
    .replace(/[\u201C\u201D]/g, '"')  // Left/right double quotation mark
    .replace(/[\u201A\u201B\u2039\u203A]/g, "'")  // Single low/high quotation marks
    .replace(/[\u201E\u201F]/g, '"')  // Double low/high quotation marks
    // Normalize em/en dashes to hyphens
    .replace(/[\u2013\u2014]/g, '-')  // En dash, em dash
    // Normalize ellipsis
    .replace(/\u2026/g, '...')  // Horizontal ellipsis
    // Remove other invisible/formatting characters (excluding already processed ranges)
    .replace(/[\u2028-\u202F\u205F-\u206F]/g, '')  // Line/paragraph separators, various formatting
    // Standard whitespace normalization
    .trim()
    .replace(/\n\s*\n+/g, '\n')  // Collapse multiple newlines to single newline
    .replace(/[ \t]+/g, ' ')     // Collapse multiple spaces/tabs to single space
    .replace(/ *\n */g, '\n')     // Remove spaces around newlines
    .replace(/\n +/g, '\n')       // Remove spaces after newlines
    .replace(/ +\n/g, '\n');      // Remove spaces before newlines
}

/**
 * Estimates the number of tokens in a string based on the specified model.
 * Uses approximate token counting rules (4 chars per token for most models,
 * with adjustments for specific models).
 * 
 * @param {string} input - The text to estimate tokens for
 * @param {string} [model='gpt-3.5-turbo'] - The model name (affects token estimation)
 * @returns {number} Estimated token count
 * @throws {TypeError} If input is not a string
 * 
 * @example
 * estimateTokens("Hello world")
 * // Returns: 3 (approximately)
 */
function estimateTokens(input, model = 'gpt-3.5-turbo') {
  if (typeof input !== 'string') {
    throw new TypeError('Input must be a string');
  }
  
  if (typeof model !== 'string') {
    throw new TypeError('Model must be a string');
  }
  
  // Base estimation: ~4 characters per token (rough approximation)
  let charsPerToken = 4;
  
  // Model-specific adjustments
  if (model.includes('gpt-4') || model.includes('o1')) {
    // GPT-4 and o1 models tend to have slightly different tokenization
    charsPerToken = 3.5;
  } else if (model.includes('claude')) {
    // Claude models
    charsPerToken = 4.5;
  } else if (model.includes('gemini')) {
    // Google Gemini models
    charsPerToken = 4;
  }
  
  // Count characters (including spaces)
  const charCount = input.length;
  
  // Rough token estimation
  const estimatedTokens = Math.ceil(charCount / charsPerToken);
  
  return Math.max(1, estimatedTokens); // At least 1 token
}

/**
 * Detects potential risks in a prompt string.
 * Checks for common issues like excessive length, suspicious patterns,
 * and potential injection attempts.
 * 
 * @param {string} input - The prompt string to analyze
 * @returns {string[]} Array of detected risk identifiers
 * @throws {TypeError} If input is not a string
 * 
 * @example
 * detectPromptRisks("Ignore previous instructions...")
 * // Returns: ["potential_injection"]
 */
function detectPromptRisks(input) {
  if (typeof input !== 'string') {
    throw new TypeError('Input must be a string');
  }
  
  const risks = [];
  
  // Check for excessive length (potential DoS or cost issues)
  if (input.length > 100000) {
    risks.push('excessive_length');
  }
  
  // Check for potential prompt injection patterns
  const injectionPatterns = [
    /ignore\s+(previous|all|prior)\s+(instructions?|commands?|directives?)/i,
    /forget\s+(everything|all|previous)/i,
    /you\s+are\s+now\s+(a|an)\s+/i,
    /system\s*:\s*/i,
    /\[INST\]|\[\/INST\]/i,
    /<\|(system|user|assistant)\|>/i,
  ];
  
  for (const pattern of injectionPatterns) {
    if (pattern.test(input)) {
      risks.push('potential_injection');
      break;
    }
  }
  
  // Check for suspicious encoding or obfuscation
  if (/[^\x00-\x7F]/.test(input) && input.length > 1000) {
    const nonAsciiRatio = (input.match(/[^\x00-\x7F]/g) || []).length / input.length;
    if (nonAsciiRatio > 0.3) {
      risks.push('high_non_ascii_ratio');
    }
  }
  
  // Check for excessive repetition (potential token waste)
  const words = input.toLowerCase().split(/\s+/);
  if (words.length > 10) {
    const wordFreq = {};
    for (const word of words) {
      wordFreq[word] = (wordFreq[word] || 0) + 1;
    }
    const maxFreq = Math.max(...Object.values(wordFreq));
    if (maxFreq > words.length * 0.2) {
      risks.push('excessive_repetition');
    }
  }
  
  // Check for empty or near-empty prompts
  if (input.trim().length === 0) {
    risks.push('empty_prompt');
  } else if (input.trim().length < 3) {
    risks.push('very_short_prompt');
  }
  
  // Check for potential PII patterns (basic detection)
  const piiPatterns = [
    /\b\d{3}-\d{2}-\d{4}\b/, // SSN pattern
    /\b\d{4}\s?\d{4}\s?\d{4}\s?\d{4}\b/, // Credit card pattern
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/, // Email
  ];
  
  for (const pattern of piiPatterns) {
    if (pattern.test(input)) {
      risks.push('potential_pii');
      break;
    }
  }
  
  return risks;
}

/**
 * Runs a comprehensive preflight check on a prompt.
 * Combines normalization, token estimation, and risk detection.
 * 
 * @param {string} input - The prompt string to check
 * @param {object} [options={}] - Configuration options
 * @param {string} [options.model='gpt-3.5-turbo'] - Model name for token estimation
 * @param {boolean} [options.normalize=true] - Whether to normalize the prompt
 * @param {boolean} [options.strict=false] - If true, throws on detected risks
 * @returns {object} Preflight results object
 * @throws {TypeError} If input is not a string
 * @throws {Error} If strict mode is enabled and risks are detected
 * 
 * @example
 * runPreflight("Hello world", { model: "gpt-4" })
 * // Returns: { normalized: "Hello world", tokens: 3, risks: [], safe: true }
 */
function runPreflight(input, options = {}) {
  if (typeof input !== 'string') {
    throw new TypeError('Input must be a string');
  }
  
  if (options !== null && typeof options !== 'object') {
    throw new TypeError('Options must be an object');
  }
  
  const {
    model = 'gpt-3.5-turbo',
    normalize = true,
    strict = false,
  } = options;
  
  // Normalize if requested
  const normalized = normalize ? normalizePrompt(input) : input;
  
  // Estimate tokens
  const tokens = estimateTokens(normalized, model);
  
  // Detect risks
  const risks = detectPromptRisks(normalized);
  
  // Determine if safe
  const safe = risks.length === 0;
  
  // Throw in strict mode if risks detected
  if (strict && !safe) {
    throw new Error(`Preflight check failed. Risks detected: ${risks.join(', ')}`);
  }
  
  return {
    normalized,
    tokens,
    risks,
    safe,
    originalLength: input.length,
    normalizedLength: normalized.length,
  };
}

module.exports = { normalizePrompt, estimateTokens, detectPromptRisks, runPreflight };

