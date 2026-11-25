export interface ConfigIssue {
  key: string
  problem: string
}

export class ConfigError extends Error {
  readonly issues: ConfigIssue[]

  constructor(issues: ConfigIssue[]) {
    super(formatIssues(issues))
    this.name = 'ConfigError'
    this.issues = issues
  }

  format(nameOf: (key: string) => string = (key) => key): string {
    return formatIssues(this.issues, nameOf)
  }
}

function formatIssues(
  issues: ConfigIssue[],
  nameOf: (key: string) => string = (key) => key,
): string {
  const lines = issues.map(
    (issue) => `  ${nameOf(issue.key)}: ${issue.problem}`,
  )
  return ['Invalid Open Data Hub configuration:', ...lines].join('\n')
}
