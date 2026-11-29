import { createRequest } from '..';

const baseUrl = '/output-style/';
const request = createRequest(baseUrl);

export interface OutputStyleConfig {
  enable: boolean;
  stripEmoji: boolean;
  replySuffix: string;
  redactSecrets: boolean;
  extraHidden: string[];
  debugAudit: boolean;
}

export interface OutputStyleAuditEntry {
  time: number;
  target: string;
  group: boolean;
  hits: string[];
  beforeLen: number;
  afterLen: number;
  preview: string;
}

type OutputStyleResponse = { result: true } | { result: false; err?: string };

export function getOutputStyle() {
  return request<
    | { result: false; err?: string }
    | {
        result: true;
        config: OutputStyleConfig;
        audit: OutputStyleAuditEntry[];
      }
  >('get', 'get');
}

export function setOutputStyle(config: OutputStyleConfig) {
  return request<OutputStyleResponse>('post', 'set', config);
}

export function testOutputStyle(text: string, config: OutputStyleConfig) {
  return request<
    | { result: false; err?: string }
    | {
        result: true;
        text: string;
        hits: string[];
      }
  >('post', 'test', { text, config });
}

export function getOutputStyleAudit() {
  return request<
    | { result: false; err?: string }
    | {
        result: true;
        audit: OutputStyleAuditEntry[];
      }
  >('get', 'audit');
}

export function clearOutputStyleAudit() {
  return request<OutputStyleResponse>('post', 'audit/clear');
}
