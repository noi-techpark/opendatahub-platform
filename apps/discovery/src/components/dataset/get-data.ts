/** The console's page that creates a token, on the console named by the runtime configuration. */
export function tokenPageUrl(consoleUrl: string): string {
  return `${consoleUrl.replace(/\/+$/, '')}/credentials/new`
}
