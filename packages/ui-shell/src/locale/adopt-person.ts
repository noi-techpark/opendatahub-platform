import { adoptLanguage, type LanguageSource } from './adopt-language.ts'

/** Resolves when `work` settles or `wait` ms have passed; the work goes on in the background. */
function within(work: Promise<unknown>, wait: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, wait)
    const done = () => {
      clearTimeout(timer)
      resolve()
    }
    work.then(done, done)
  })
}

/**
 * For a person who has just signed in: waits for IAM's answer about them, at most `wait` ms, and
 * adopts their language, so the page they land on shows both. The shell has already signed the
 * controller in for them. An IAM that is slow leaves it to `connectLocale`, which adopts the
 * language when the answer comes.
 */
export async function adoptPerson(
  source: LanguageSource,
  wait: number,
): Promise<void> {
  const subject = source.session.subject.get()
  if (subject === '') return
  await within(adoptLanguage(source, subject), wait)
}
