export type Tone =
  'green' | 'blue' | 'yellow' | 'red' | 'white' | 'calm' | 'black' | 'reference'

export interface Badge {
  label: string
  tone: Tone
}
