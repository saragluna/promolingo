function timestamp() {
  return new Date().toISOString();
}

export function log(message, ...details) {
  console.log(`[${timestamp()}] ${message}`, ...details);
}

export function logError(message, ...details) {
  console.error(`[${timestamp()}] ${message}`, ...details);
}