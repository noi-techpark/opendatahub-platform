const version = '2.18.2'
const modules = ['databind', 'core', 'annotations'] as const

/** Fetches the three Jackson jars next to the file; `mvn dependency:copy` needs no project. */
export const jacksonInstall = `for m in ${modules.join(' ')}; do mvn -q dependency:copy -Dartifact=com.fasterxml.jackson.core:jackson-$m:${version} -DoutputDirectory=.; done`

export const jacksonRun = (main: string) =>
  `java -cp "${modules.map((m) => `jackson-${m}-${version}.jar`).join(':')}" ${main}.java`
