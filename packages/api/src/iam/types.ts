export interface Role {
  name: string
  /** Carried by every token of the user, whatever the token's own grants. */
  inherited: boolean
}

/** What the user holds in one API; `clientId` is the Keycloak client the API is registered as. */
export interface ApiAccess {
  clientId: string
  label: string
  roles: Role[]
}

export interface Me {
  id: string
  username: string
  firstName: string
  lastName: string
  /** The two names joined, as IAM shows the person. */
  name: string
  email: string
  /** False only for an address that was never proved; a changed address is written verified. */
  emailVerified: boolean
  /** The language the user saved in IAM, as a lower-case tag; `null` while unset. */
  locale: string | null
}

/** Which changes the account allows; an account with no password here can change neither it nor its email. */
export interface AccountCapabilities {
  canChangeName: boolean
  canChangeEmail: boolean
  canChangePassword: boolean
}

/** The names to change; a name left out is kept. */
export interface NameChange {
  firstName?: string
  lastName?: string
}

export interface PasswordChange {
  currentPassword: string
  newPassword: string
}

/** What `PUT /v1/me/password` answers. */
export interface PasswordChanged {
  /**
   * True when IAM ended the person's other sign-ins; false when it could not (the session was not
   * identified, or the backend failed). The password is changed either way, and API tokens are kept.
   */
  otherSessionsEnded: boolean
}

export interface EmailChange {
  email: string
  /** Asked again, so a session left open cannot move the address. */
  currentPassword: string
}

/** The user's settings; `PUT` replaces them, so `locale` is always sent. */
export interface Preferences {
  locale: string | null
}

/** A tool the user may open: an open tool, or one of a client the user holds a role on. */
export interface App {
  id: string
  label: string
  url: string
  icon: string | null
  /** Language tag to text; empty when IAM has none. */
  description: Record<string, string>
  /** True for a tool every signed-in user sees, whatever their roles. */
  open: boolean
}

/** An API client a token can be scoped to. */
export interface ApiClient {
  clientId: string
  label: string
}

/** Roles per API client, `{ "opendatahub-catalog": ["catalog-editor"] }`. */
export type Grants = Record<string, string[]>

export interface ApiToken {
  id: string
  name: string
  grants: Grants
  /** The roles the token carries now: its grants narrowed to what the owner still holds. */
  effective: Grants
  createdAt: string
  expiresAt: string | null
  lastUsedAt: string | null
  expired: boolean
}

export interface NewApiToken {
  name: string
  grants: Grants
  expiresInDays?: number
}

export interface CreatedApiToken {
  token: ApiToken
  /** Shown once; IAM keeps only a hash. */
  secret: string
}

/** One user data namespace: a JSON object of at most 64 KiB. */
export type UserData = Record<string, unknown>

/** A namespace with the version IAM answered it with, the `ETag` as sent (opaque, quotes included). */
export interface StoredData {
  data: UserData
  version: string
}

/**
 * What a write requires of the stored namespace: `ifMatch` the version that was read,
 * `create` that nothing is stored yet. A write without a condition replaces unconditionally.
 * A condition that does not hold is an `IamError` with status 412 and code `precondition_failed`.
 */
export type DataCondition = { ifMatch: string } | { create: true }

export class IamError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'IamError'
    this.status = status
    this.code = code
  }
}

export interface IamClient {
  me(): Promise<Me>
  /** `PATCH /v1/me`: changes the names given and answers the person as IAM now holds them. */
  changeName(change: NameChange): Promise<Me>
  /** `GET /v1/me/account`. */
  accountCapabilities(): Promise<AccountCapabilities>
  /**
   * `PUT /v1/me/password`. A wrong current password is an `IamError` with code
   * `invalid_current_password`; a password the backend's policy refuses is `password_policy`,
   * whose message is the backend's own explanation of the rule.
   */
  changePassword(change: PasswordChange): Promise<PasswordChanged>
  /**
   * `POST /v1/me/email`: changes nothing yet and mails a confirmation link to the new address. The
   * answer is the same whatever the address's state, so it says nothing about other accounts.
   */
  changeEmail(change: EmailChange): Promise<void>
  /**
   * `POST /v1/me/email/confirm`: the token of the mailed link, for the person it was made for. The
   * address becomes the account's, verified, and IAM tells the old one. A link that is expired, used,
   * or made for another account is `invalid_token`; an address taken meanwhile is `email_taken`.
   */
  confirmEmail(token: string): Promise<Me>
  /** `PUT /v1/me/preferences`: IAM's answer to a language switch, or `null` to clear it. */
  putPreferences(preferences: Preferences): Promise<Preferences>
  apps(): Promise<App[]>
  /** Roles per API client, only the clients the user holds a role in, composite roles expanded. */
  access(): Promise<ApiAccess[]>
  /** Every API client a token can be scoped to. */
  apis(): Promise<ApiClient[]>
  listTokens(): Promise<ApiToken[]>
  createToken(token: NewApiToken): Promise<CreatedApiToken>
  revokeToken(id: string): Promise<void>
  getData(namespace: string): Promise<StoredData | undefined>
  putData(
    namespace: string,
    data: UserData,
    condition?: DataCondition,
  ): Promise<StoredData>
  deleteData(namespace: string): Promise<void>
}
