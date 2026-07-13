// Builds the final text prompt sent to the image model from the structured
// fields provided by the caller.
const ALLOWED_STYLES = new Set([
  'modern',
  'minimalist',
  'vintage',
  'elegant',
  'playful',
  'bold',
  'rustic',
  'luxury',
]);

export function isAllowedStyle(style) {
  return ALLOWED_STYLES.has(String(style).toLowerCase());
}

export function listStyles() {
  return [...ALLOWED_STYLES];
}

/**
 * Compose a descriptive prompt for the restaurant poster.
 *
 * @param {{style?: string, prompt?: string, restaurantName?: string,
 *   additionalDetails?: string}} fields
 * @returns {string}
 */
export function buildPosterPrompt(fields = {}) {
  const { style, prompt, restaurantName, additionalDetails } = fields;

  const parts = [
    'Create a single, high-quality promotional poster for a restaurant using the provided reference photos of the restaurant environment and food.',
  ];

  if (restaurantName && restaurantName.trim()) {
    parts.push(`The restaurant is called "${restaurantName.trim()}"; feature this name prominently.`);
  }

  if (style && style.trim()) {
    parts.push(`Use a ${style.trim()} visual style.`);
  }

  if (prompt && prompt.trim()) {
    parts.push(prompt.trim());
  }

  if (additionalDetails && additionalDetails.trim()) {
    parts.push(additionalDetails.trim());
  }

  parts.push(
    'Compose an appealing layout with clear focal points, balanced typography space, and vibrant, appetising colours suitable for print and social media.'
  );

  return parts.join(' ');
}

export default { buildPosterPrompt, isAllowedStyle, listStyles };
