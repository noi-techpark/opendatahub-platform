import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { server } from '../../../../test/mocks/server.ts'
import { flowText } from '../../../../test/forms.ts'
import { ApiError } from '../../../api/result.ts'
import { validateFlowText } from '../../../composables/use-engine.ts'
import { loadFlow } from '../../../flowdoc/index.ts'
import { mapProblems } from './problems.ts'

describe('validateFlowText', () => {
  it('posts the text as it is and returns the problems with their positions', async () => {
    let body: unknown
    server.use(
      http.post('*/orchestrator/flows/validate', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({
          valid: false,
          problems: [
            {
              path: 'steps[1].with.records',
              line: 20,
              column: 17,
              message: 'not an output',
            },
          ],
        })
      }),
    )
    const answer = await validateFlowText(flowText)
    expect(body).toEqual({ content: flowText })
    expect(mapProblems(loadFlow(flowText), answer.problems)).toMatchObject([
      { stepId: 'schema', field: 'with.records', line: 20, column: 17 },
    ])
  })

  it('throws when the request itself fails', async () => {
    server.use(
      http.post('*/orchestrator/flows/validate', () =>
        HttpResponse.json(
          { title: 'Forbidden', detail: 'Requires role pipeline-viewer.' },
          { status: 403 },
        ),
      ),
    )
    await expect(validateFlowText(flowText)).rejects.toBeInstanceOf(ApiError)
  })
})
