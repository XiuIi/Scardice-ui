import { isAxiosError } from 'axios';
import { ElMessage } from 'element-plus';
import { getJsReloadStatus, reloadJS, type JsReloadProgress, type JsReloadStatus } from '~/api/js';
import { showProgressMessage } from '~/utils/progress-message';

interface JsReloadWithProgressOptions {
  afterReload?: () => Promise<void>;
  successMessage?: string;
  testModeMessage?: string;
}

interface JsReloadWithProgressResult {
  ok: boolean;
  testMode?: boolean;
  status?: JsReloadStatus;
  failures?: number;
}

let activeReload: Promise<JsReloadWithProgressResult> | null = null;

function delay(ms: number) {
  return new Promise<void>(resolve => window.setTimeout(resolve, ms));
}

function getReloadErrorMessage(error: unknown) {
  if (isAxiosError(error)) {
    if (error.response?.status === 400 || error.response?.status === 409) {
      return '已有 JS 重载正在进行中，请稍候。';
    }
    if (error.response?.status === 403) {
      return '没有权限重载 JS，请重新登录后再试。';
    }
    if (error.code === 'ECONNABORTED' || error.code === 'ERR_NETWORK' || !error.response) {
      return '连接不到服务器，无法确认 JS 重载状态。';
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return '重载 JS 失败，请检查服务器状态。';
}

function formatProgressMessage(progress: JsReloadProgress) {
  if (progress.scriptName) {
    return `${progress.message}：${progress.scriptName}`;
  }
  return progress.message || '正在重载 JS，请稍候。';
}

async function runJsReloadWithProgressInner(
  options: JsReloadWithProgressOptions,
): Promise<JsReloadWithProgressResult> {
  const progressMessage = showProgressMessage({
    title: '正在重载 JS',
    message: '已发起重载请求，正在等待服务器开始处理。',
    percentage: 0,
    type: 'info',
    showClose: false,
  });
  let polling = true;

  const pollProgress = async () => {
    while (polling) {
      try {
        const progress = await getJsReloadStatus();
        progressMessage.update({
          indeterminate: progress.running && progress.percentage <= 0,
          message: formatProgressMessage(progress),
          percentage: progress.percentage,
          status: progress.error
            ? 'exception'
            : !progress.running && (progress.failures ?? 0) > 0
              ? 'warning'
              : undefined,
        });
      } catch {
        progressMessage.update({
          indeterminate: true,
          message: '重载请求已发出，正在等待服务器返回进度。',
          percentage: undefined,
        });
      }
      await delay(350);
    }
  };

  const pollPromise = pollProgress();

  try {
    const response = await reloadJS();
    polling = false;
    await pollPromise;

    if (response.testMode) {
      progressMessage.close();
      ElMessage.success(options.testModeMessage ?? '展示模式无法重载 JS');
      return { ok: true, testMode: true };
    }

    let finalProgress: JsReloadProgress | undefined;
    try {
      finalProgress = await getJsReloadStatus();
    } catch {
      finalProgress = undefined;
    }

    const status = response.status ?? 'success';
    const failures = response.failures ?? finalProgress?.failures ?? 0;
    const hasFailures = status === 'partial_failure' || status === 'failed' || failures > 0;
    const finalStatus = status === 'failed' ? 'exception' : hasFailures ? 'warning' : 'success';
    const finalMessage =
      response.message ||
      finalProgress?.message ||
      (hasFailures
        ? `JS 重载完成，但有 ${failures} 个脚本加载失败`
        : 'JS 重载完成，正在刷新界面数据。');

    progressMessage.update({
      indeterminate: false,
      message: finalMessage,
      percentage: finalProgress?.percentage ?? 100,
      status: finalStatus,
    });

    if (options.afterReload) {
      progressMessage.update({
        message: 'JS 重载完成，正在刷新界面数据。',
        percentage: 98,
        status: undefined,
      });
      await options.afterReload();
      progressMessage.update({
        message: 'JS 重载完成，界面数据已刷新。',
        percentage: 100,
        status: finalStatus,
      });
    }

    await delay(500);
    progressMessage.close();
    if (status === 'failed') {
      ElMessage.error(response.message ?? 'JS 重载失败，请查看日志');
      return { ok: false, status, failures };
    }
    if (hasFailures) {
      ElMessage.warning(response.message ?? `JS 重载完成，但有 ${failures} 个脚本加载失败`);
      return { ok: true, status, failures };
    }
    ElMessage.success(options.successMessage ?? '已重载 JS');
    return { ok: true, status, failures };
  } catch (error) {
    polling = false;
    await pollPromise;
    progressMessage.close();
    ElMessage.error(getReloadErrorMessage(error));
    return { ok: false };
  }
}

export function runJsReloadWithProgress(
  options: JsReloadWithProgressOptions = {},
): Promise<JsReloadWithProgressResult> {
  if (activeReload) {
    ElMessage.info('JS 重载已在进行中，请稍候。');
    return activeReload;
  }

  activeReload = runJsReloadWithProgressInner(options).finally(() => {
    activeReload = null;
  });
  return activeReload;
}
