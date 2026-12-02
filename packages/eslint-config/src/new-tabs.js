// Links open in the same tab. A new tab is an exception the user decides case by case; each package
// declares the files holding one with allowNewTabs, so the list stays in one place per package.
const message =
  "Links open in the same tab. A link whose purpose is a new tab is listed in its package's allowNewTabs."

const scriptRule = [
  'error',
  { selector: "Literal[value='_blank']", message },
  {
    selector:
      "CallExpression[callee.object.name='window'][callee.property.name='open']",
    message,
  },
]

const ignores = ['**/*.test.ts', '**/*.spec.ts', 'e2e/**']

// Elements that render a link; other components may have a `target` prop of their own, such as a
// flow's target.
const links = '/^(a|form|Button|SmartLink|RouterLink|router-link)$/'

export const noNewTabs = [
  {
    files: ['**/*.{ts,vue}'],
    ignores,
    rules: { 'no-restricted-syntax': scriptRule },
  },
  {
    files: ['**/*.vue'],
    ignores,
    rules: {
      'vue/no-restricted-static-attribute': [
        'error',
        { key: 'target', value: '_blank', message },
      ],
      'vue/no-restricted-v-bind': [
        'error',
        { argument: 'target', element: links, message },
      ],
    },
  },
]

export function allowNewTabs(files) {
  return [
    {
      files,
      rules: {
        'no-restricted-syntax': 'off',
        'vue/no-restricted-static-attribute': 'off',
        'vue/no-restricted-v-bind': 'off',
      },
    },
  ]
}
