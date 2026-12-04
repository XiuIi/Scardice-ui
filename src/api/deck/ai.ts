import { createRequest, uploadHttp } from '..';

const baseUrl = '/deck/ai/';
const request = createRequest(baseUrl);

export interface DeckAIModelsCache {
  fetchedAt: string;
  items: string[];
}

export interface DeckAIProviderView {
  id: string;
  name: string;
  baseUrl: string;
  hasKey: boolean;
  apiFormat: 'openai' | 'anthropic';
  timeoutSec: number;
  modelsCache?: DeckAIModelsCache;
}

export interface DeckAIPreset {
  id: string;
  label: string;
  providerId: string;
  model: string;
}

export interface DeckAILimits {
  maxUploadMB: number;
  maxExtractedMB: number;
  maxSourceKB: number;
  maxSampleKB: number;
  parserTimeoutSec: number;
  jobTimeoutSec: number;
  maxParserCodeKB: number;
  maxOutputMB: number;
}

export interface DeckAIConfigView {
  schemaVersion: number;
  enabled: boolean;
  activePresetId: string;
  providers: DeckAIProviderView[];
  presets: DeckAIPreset[];
  limits: DeckAILimits;
  configError?: string;
}

export interface DeckAICandidate {
  index: number;
  path: string;
  name: string;
  size: number;
  ext: string;
  score: number;
  tooLarge?: boolean;
  warning?: string;
}

export interface DeckAIPrecheckAttempt {
  format: string;
  ok: boolean;
  err?: string;
  groups: number;
  items: number;
}

export interface DeckAIPrecheck {
  ready: boolean;
  selectedFormat?: string;
  selectedCandidate: number;
  resultName?: string;
  resultExt?: string;
  groups: number;
  items: number;
  encoding?: string;
  converted: boolean;
  attempts: DeckAIPrecheckAttempt[];
  warnings?: string[];
}

export interface DeckAIJobModel {
  providerId: string;
  providerName: string;
  presetId: string;
  presetLabel: string;
  model: string;
  baseUrlHost: string;
}

export interface DeckAIJobMeta {
  id: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  sourceName: string;
  sourceSize: number;
  isZip: boolean;
  encoding?: string;
  converted: boolean;
  candidateIndex: number;
  candidates: DeckAICandidate[];
  precheck?: DeckAIPrecheck;
  resultName?: string;
  resultExt?: string;
  resultSize?: number;
  groups?: number;
  items?: number;
  model?: DeckAIJobModel;
  stage?: string;
  error?: string;
  warnings?: string[];
  attempts?: number;
  tokensIn?: number;
  tokensOut?: number;
}

export interface DeckAIJobSummary {
  id: string;
  status: string;
  sourceName: string;
  sourceSize: number;
  isZip: boolean;
  createdAt: string;
  updatedAt: string;
  resultName?: string;
  resultExt?: string;
  resultSize?: number;
  groups?: number;
  items?: number;
  model?: DeckAIJobModel;
  stage?: string;
  error?: string;
  attempts?: number;
  tokensIn?: number;
  tokensOut?: number;
}

export interface DeckAIModelsResult {
  items: string[];
  fetchedAt: string;
  cached: boolean;
}

export interface DeckAIProviderInput {
  id?: string;
  name: string;
  baseUrl: string;
  apiKey?: string;
  clearKey?: boolean;
  apiFormat?: 'openai' | 'anthropic';
  timeoutSec: number;
}

export interface DeckAIPresetInput {
  id?: string;
  label?: string;
  providerId: string;
  model: string;
  activate?: boolean;
}

export type DeckAIConfigResponse =
  | { result: false; err?: string }
  | { result: true; config: DeckAIConfigView };

export type DeckAIJobResponse =
  | { result: false; err?: string }
  | { result: true; job: DeckAIJobMeta };

export function getDeckAIConfig() {
  return request<DeckAIConfigView>('get', 'config');
}

export function setDeckAIEnabled(enabled: boolean) {
  return request<DeckAIConfigResponse>('post', 'config', { enabled });
}

export function upsertDeckAIProvider(input: DeckAIProviderInput) {
  return request<DeckAIConfigResponse>('post', 'providers', input);
}

export function clearDeckAIProviderKey(pid: string) {
  return request<DeckAIConfigResponse>('post', `providers/${pid}/clearKey`);
}

export function testDeckAIProvider(pid: string) {
  return request<
    | { result: false; err?: string }
    | { result: true; config: DeckAIConfigView; models: DeckAIModelsResult }
  >('post', `providers/${pid}/test`);
}

export function deleteDeckAIProvider(pid: string) {
  return request<DeckAIConfigResponse>('delete', `providers/${pid}`);
}

export function getDeckAIProviderModels(pid: string, refresh = false) {
  return request<DeckAIModelsResult & { result?: false; err?: string }>(
    'get',
    `providers/${pid}/models`,
    {
      refresh: refresh ? '1' : undefined,
    },
  );
}

export function upsertDeckAIPreset(input: DeckAIPresetInput) {
  return request<DeckAIConfigResponse>('post', 'presets', input);
}

export function activateDeckAIPreset(mid: string) {
  return request<DeckAIConfigResponse>('post', `presets/${mid}/activate`);
}

export function deleteDeckAIPreset(mid: string) {
  return request<DeckAIConfigResponse>('delete', `presets/${mid}`);
}

export function getDeckAIPrompt() {
  return request<{ version: string; text: string }>('get', 'prompt');
}

export function importDeckAIFile(file: Blob) {
  const formData = new FormData();
  formData.append('file', file);
  // 导入是非幂等 POST，使用不重试的独立实例，超时放宽到 180s。
  return uploadHttp.request<DeckAIJobResponse, DeckAIJobResponse>({
    method: 'post',
    url: 'deck/ai/import',
    data: formData,
    timeout: 180000,
  });
}

export function listDeckAIJobs() {
  return request<{ result: boolean; jobs: DeckAIJobSummary[] }>('get', 'jobs');
}

export function getDeckAIJob(id: string) {
  return request<DeckAIJobResponse>('get', `jobs/${id}`);
}

export function selectDeckAIJobCandidate(id: string, index: number) {
  return request<DeckAIJobResponse>('post', `jobs/${id}/candidate`, { index });
}

export function convertDeckAIJob(id: string) {
  return request<DeckAIJobResponse>('post', `jobs/${id}/convert`);
}

export function cancelDeckAIJob(id: string) {
  return request<DeckAIJobResponse>('post', `jobs/${id}/cancel`);
}

export function retryDeckAIJob(id: string) {
  return request<DeckAIJobResponse>('post', `jobs/${id}/retry`);
}

export function deleteDeckAIJob(id: string) {
  return request<{ result: boolean; err?: string }>('delete', `jobs/${id}`);
}

export function getDeckAIJobFile(
  id: string,
  kind: 'source' | 'candidate' | 'parser' | 'result' | 'log',
  download = false,
) {
  return request<Blob>(
    'get',
    `jobs/${id}/file`,
    { kind, download: download ? '1' : undefined },
    'form',
    {
      responseType: 'blob',
      timeout: 120000,
    },
  );
}

export function getDeckAIJobBundle(id: string) {
  return request<Blob>('get', `jobs/${id}/bundle`, undefined, 'form', {
    responseType: 'blob',
    timeout: 120000,
  });
}

export function unwrapDeckAIConfig(response: DeckAIConfigResponse): DeckAIConfigView {
  if (!response.result) {
    throw new Error(response.err || '操作失败');
  }
  return response.config;
}

export function unwrapDeckAIJob(response: DeckAIJobResponse): DeckAIJobMeta {
  if (!response.result) {
    throw new Error(response.err || '操作失败');
  }
  return response.job;
}
