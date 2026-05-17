/**
 * Strip comments and trailing commas from JSONC content.
 * Approximative — does not understand string literals; values containing
 * "//" or "/*" may be mangled. Avoid embedding such literals in config.
 */
export function stripJsonComments(str) {
  let out = str.replace(/\/\*[\s\S]*?\*\//g, '');
  out = out.replace(/(?<!:)\/\/[^\n]*/g, '');
  out = out.replace(/,(\s*[}\]])/g, '$1');
  return out;
}
