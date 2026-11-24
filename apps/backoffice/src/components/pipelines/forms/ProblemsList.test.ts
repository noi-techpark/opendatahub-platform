import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { loadFlow } from '../../../flowdoc/index.ts'
import ProblemsList from './ProblemsList.vue'
import { mapProblems } from './problems.ts'
import { flowText } from '../../../../test/forms.ts'

const problems = mapProblems(loadFlow(flowText), [
  {
    path: 'steps[1].with.records',
    line: 20,
    column: 17,
    message: 'steps.fetch.outputs.rows is not an output of step fetch',
  },
  { path: 'steps', message: 'cycle: tiles -> write -> tiles' },
])

function status(wrapper: ReturnType<typeof mount>) {
  return wrapper.find('[role="status"]').text()
}

describe('problems list', () => {
  it('lists every problem with its step, path and position', () => {
    const wrapper = mount(ProblemsList, { props: { problems, valid: false } })
    expect(status(wrapper)).toBe('2 problems')
    const items = wrapper.findAll('li')
    expect(items[0]!.text()).toContain(
      'schema: steps.fetch.outputs.rows is not an output of step fetch',
    )
    expect(items[0]!.text()).toContain(
      'steps[1].with.records, line 20, column 17',
    )
    expect(items[1]!.text()).toContain('cycle: tiles -> write -> tiles')
    expect(items[1]!.text()).toContain('steps')
  })

  it('says when there is nothing to fix', () => {
    const wrapper = mount(ProblemsList, {
      props: { problems: [], valid: true },
    })
    expect(status(wrapper)).toBe('No problems')
    expect(wrapper.find('ul').exists()).toBe(false)
  })

  it('says it is waiting for the first answer, and again when text changed since', () => {
    expect(
      status(mount(ProblemsList, { props: { problems: [], valid: null } })),
    ).toBe('Checking the flow')
    expect(
      status(
        mount(ProblemsList, { props: { problems, valid: false, stale: true } }),
      ),
    ).toBe('2 problems, checking again')
  })

  it('reports that validation could not run', () => {
    const wrapper = mount(ProblemsList, {
      props: {
        problems: [],
        valid: null,
        failure: 'The engine is not reachable.',
      },
    })
    expect(status(wrapper)).toBe(
      'Validation is unavailable: The engine is not reachable.',
    )
  })

  it('selects a problem with a button, so the keyboard reaches it', async () => {
    const wrapper = mount(ProblemsList, { props: { problems, valid: false } })
    const buttons = wrapper.findAll('button')
    expect(buttons).toHaveLength(2)
    await buttons[0]!.trigger('click')
    expect(wrapper.emitted('select')![0]![0]).toMatchObject({
      stepId: 'schema',
      line: 20,
    })
  })
})
