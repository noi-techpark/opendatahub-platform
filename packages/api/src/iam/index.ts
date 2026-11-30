// Stopgap: IAM publishes no OpenAPI document yet, so this folder is written by hand from
// opendatahub-iam's README and internal/server (me.go, account.go). Replace it with a generated client (as for
// the catalog) when IAM has a contract; the exported names then stay.
export { createIamClient } from './client.ts'
export {
  IamError,
  type AccountCapabilities,
  type ApiAccess,
  type ApiClient,
  type ApiToken,
  type App,
  type CreatedApiToken,
  type DataCondition,
  type EmailChange,
  type Grants,
  type IamClient,
  type Me,
  type NameChange,
  type NewApiToken,
  type PasswordChange,
  type PasswordChanged,
  type Preferences,
  type Role,
  type StoredData,
  type UserData,
} from './types.ts'
