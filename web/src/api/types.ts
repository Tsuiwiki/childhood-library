/** Contracts mirror the backend, never invent a second source of truth.
 * envelope: app/schemas/common.py L7-L12
 * codes:    app/core/errors.py L17-L26
 * domains:  app/api/v1/router.py DOMAIN_NAMES
 */

export const ERROR_CODES = [
  'OK',
  'VALIDATION_ERROR',
  'NOT_FOUND',
  'METHOD_NOT_ALLOWED',
  'NOT_IMPLEMENTED',
  'HTTP_ERROR',
  'FORBIDDEN',
  'NOT_READY',
  'INTERNAL_ERROR',
] as const

export type ErrorCode = (typeof ERROR_CODES)[number]

export const DOMAIN_NAMES = [
  'catalog',
  'versions',
  'sources',
  'rights',
  'reviews',
  'media',
  'ingestion',
] as const

export type DomainName = (typeof DOMAIN_NAMES)[number]

export interface ApiEnvelope<T = unknown> {
  code: string
  message: string
  data: T | null
  request_id: string
}

export interface HealthData {
  status: string
  service: string
  environment: string
  version: string
  python_version: string
  api_prefix: string
  domains: string[]
  checks: { database_tcp: string; database_sql: string }
}

export interface ReadyzData {
  ready: boolean
  checks: { database_sql: string }
}

export interface MediaCapabilitiesData {
  stage: string
  provider: string
  root_exists: boolean
  read_only: boolean
  flat_object_count: number
  operations: string[]
  rights_gate: string[]
  public_url_issued: boolean
  note: string
}

/** details payload of the seven placeholder endpoints (app/api/v1/_skeleton.py L19-L23) */
export interface NotImplementedDetails {
  domain: string
  planned_from: string
}

export interface CatalogWorkSummary { id: string; slug: string; title: string; aliases: string[]; category: string; summary: string | null }
export interface CatalogSource { title: string | null; publisher: string | null; url: string | null; verification_status: string }
export interface CatalogRecording { id: string; performer: string | null; ensemble: string | null; recording_year: number | null; release_year: number | null; album: string | null; label: string | null; version_label: string | null; version_kind: string; source: CatalogSource | null; rights: { status: string; holder?: string | null; license?: string | null; evidence_url?: string | null }; publication_status: string; playback_url: string | null }
export interface CatalogWork extends CatalogWorkSummary { pillar: string; language: string | null; region: string | null; historical_context: string | null; publication_status: string; research_status: string; rights_status: string; quality_status: string; access_method: string; versions: CatalogRecording[] }
