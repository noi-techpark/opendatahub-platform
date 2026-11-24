import base from '@opendatahub/eslint-config/base'
import { importBoundaries } from '@opendatahub/eslint-config/boundaries'

export default [...base, ...importBoundaries('api')]
