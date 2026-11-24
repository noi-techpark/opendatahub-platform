const pad = (value: number) => String(value).padStart(2, '0')

/** `05.11.2027`, the day, month and year the account pages draw dates in. */
export function formatDay(date: Date): string {
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`
}

/** `03.2027`. */
export function formatMonth(date: Date): string {
  return `${pad(date.getMonth() + 1)}.${date.getFullYear()}`
}

const dayMs = 24 * 60 * 60 * 1000

export function addDays(from: Date, days: number): Date {
  return new Date(from.getTime() + days * dayMs)
}

/** Whole days from `from` to `to`, rounded up, so a token ending in 8.2 days is 9 days away. */
export function daysBetween(from: Date, to: Date): number {
  return Math.ceil((to.getTime() - from.getTime()) / dayMs)
}
