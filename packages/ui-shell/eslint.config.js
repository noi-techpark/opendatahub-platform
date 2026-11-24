import vue from '@opendatahub/eslint-config/vue'
import { importBoundaries } from '@opendatahub/eslint-config/boundaries'

export default [...vue, ...importBoundaries('ui-shell')]
