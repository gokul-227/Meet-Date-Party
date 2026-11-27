// Load optional local configuration before service modules read environment.
// Node preserves environment values already supplied by CI/deployment.
try {
  process.loadEnvFile();
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
}
