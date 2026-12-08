import type { JsPluginConfig, JsScriptInfo } from '~/type';
import { createRequest } from '..';
import type { UploadRawFile } from 'element-plus';

const baseUrl = '/js/';
const request = createRequest(baseUrl);

export function getJsStatus() {
  return request<
    | { result: true; status: boolean }
    | {
        result: false;
        err: string;
      }
  >('get', 'status');
}

export function getJsList() {
  return request<JsScriptInfo[]>('get', 'list');
}

export function getJsConfigs(pluginName?: string) {
  return request<{ [key: string]: JsPluginConfig }>(
    'get',
    'get_configs',
    pluginName ? { pluginName } : undefined,
  );
}

export function setJsConfigs(config: { [key: string]: JsPluginConfig }) {
  return request('post', 'set_configs', config);
}

export function setJsConfig(pluginName: string, key: string, value: any) {
  return request('post', 'set_config', { pluginName, key, value });
}

export function resetJsConfig(pluginName: string, key: string) {
  return request('post', 'reset_config', { pluginName, key });
}

export function deleteUnusedJsConfigs(pluginName: string, keys: string[]) {
  return request('post', 'delete_unused_configs', { pluginName, keys });
}

export function getJsRecord() {
  return request<{
    outputs: string[];
  }>('get', 'get_record');
}

export function startJsRecord() {
  return request<{ result: boolean }>('post', 'record/start');
}

export function stopJsRecord() {
  return request<{ result: boolean }>('post', 'record/stop');
}

export function uploadJs(file: UploadRawFile | Blob) {
  return request('post', 'upload', { file }, 'formdata');
}

export function deleteJs(filename: string) {
  return request('post', 'delete', { filename });
}

export type JsReloadStatus = 'success' | 'partial_failure' | 'failed' | 'busy';

export interface JsReloadResponse {
  status?: JsReloadStatus;
  total?: number;
  failures?: number;
  message?: string;
  testMode?: boolean;
}

export function reloadJS() {
  // 后端同步等待整个重载完成，耗时可能超过全局 35s；进度由 reload/status 轮询，
  // 这里不能沿用全局超时，否则进度条会在重载结束前被前端关闭。
  return request<JsReloadResponse>('post', 'reload', undefined, 'json', { timeout: 0 });
}

export interface JsReloadProgress {
  running: boolean;
  stage: string;
  message: string;
  current: number;
  total: number;
  percentage: number;
  scriptName?: string;
  startedAt?: number;
  updatedAt?: number;
  finishedAt?: number;
  error?: string;
  failures?: number;
}

export function getJsReloadStatus() {
  return request<JsReloadProgress>('get', 'reload/status');
}

export function shutDownJS() {
  return request('post', 'shutdown');
}

export function executeJS(value: string) {
  return request<{
    ret: unknown;
    outputs: string[];
    err: string;
  }>('post', 'execute', { value });
}

export function enableJS(name: string) {
  return request<{ result: boolean }>('post', 'enable', { name });
}

export function disableJS(name: string) {
  return request('post', 'disable', { name });
}

export function checkJsUpdate(filename: string) {
  return request<
    | { result: false; err: string }
    | {
        result: true;
        old: string;
        new: string;
        tempFileName: string;
      }
  >('post', 'check_update', { filename });
}

export function updateJs(tempFileName: string, filename: string) {
  return request<
    | { result: false; err: string }
    | {
        result: true;
      }
  >('post', 'update', { tempFileName, filename });
}
