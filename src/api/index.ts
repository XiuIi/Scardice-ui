import axios, {
  AxiosHeaders,
  type AxiosError,
  type AxiosHeaderValue,
  type AxiosRequestConfig,
} from 'axios';
import axiosRetry from 'axios-retry';
import qs from 'qs';

type HttpMethod = 'post' | 'get' | 'put' | 'delete';
type RequestContentType = 'form' | 'json' | 'formdata';

export function getApiBaseURL(): string {
  const pathname = window.location.pathname;
  const directory = pathname.slice(0, pathname.lastIndexOf('/') + 1) || '/';
  return `${directory}sd-api`;
}

export const urlBase = import.meta.env.DEV ? '' : getApiBaseURL().slice(0, -'/sd-api'.length);
export const apiBaseURL = `${urlBase}/sd-api`;
export const requestTimeout = 35000;

export const http = axios.create({
  baseURL: apiBaseURL,
  timeout: requestTimeout,
  withCredentials: false,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

// GET 也可能有副作用，不能按方法整体重试。这些接口要么会消费数据，
// 要么重试代价高，必须显式排除。
const nonRetryableGetSuffixes = ['baseInfo', '/story/downloadLog', 'recentMessage', 'get_record'];

axiosRetry(http, {
  retries: 3,
  retryDelay: retryCount => retryCount * 1000,
  retryCondition: error => {
    const status = error.response?.status;
    const url = error.config?.url ?? '';
    if (nonRetryableGetSuffixes.some(suffix => url === suffix || url.endsWith(suffix))) {
      return false;
    }
    if (status === 401 || status === 403) {
      return false;
    }
    // 只重试 GET/HEAD/OPTIONS 等安全方法；写操作默认不重试，避免重复掷骰、
    // 重复执行 JS、重复重载运行时或重复退群。
    return axiosRetry.isSafeRequestError(error);
  },
});

// 上传实例不挂重试：牌堆导入是非幂等 POST，网络抖动重试可能生成重复任务。
export const uploadHttp = axios.create({
  baseURL: apiBaseURL,
  timeout: 180000,
  withCredentials: false,
  headers: {
    Accept: 'application/json',
  },
});

uploadHttp.interceptors.request.use(config => {
  try {
    const token = localStorage.getItem('t');
    if (token) {
      setHeader(config, 'Authorization', token);
      setHeader(config, 'token', token);
    }
  } catch {
    // ignore storage errors
  }

  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    config.headers = AxiosHeaders.from(config.headers);
    config.headers.setContentType(false);
  }

  return config;
});

uploadHttp.interceptors.response.use(response => {
  if (response.status >= 200 && response.status < 300) {
    return response.data;
  }
  return Promise.reject(response);
}, handleResponseError);

function setHeader(config: AxiosRequestConfig, key: string, value: AxiosHeaderValue) {
  const headers =
    config.headers instanceof AxiosHeaders
      ? config.headers
      : AxiosHeaders.from(config.headers as Parameters<typeof AxiosHeaders.from>[0]);
  headers.set(key, value);
  config.headers = headers;
}

function joinPath(baseUrl: string, url: string) {
  if (!baseUrl) {
    return url;
  }
  if (!url) {
    return baseUrl;
  }
  if (baseUrl.endsWith('/') && url.startsWith('/')) {
    return `${baseUrl}${url.slice(1)}`;
  }
  if (!baseUrl.endsWith('/') && !url.startsWith('/')) {
    return `${baseUrl}/${url}`;
  }
  return `${baseUrl}${url}`;
}

function toFormData(payload: Record<string, unknown>) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(payload)) {
    if (Array.isArray(value)) {
      value.forEach(item => {
        formData.append(key, item as any);
      });
      continue;
    }
    formData.append(key, value as any);
  }
  return formData;
}

function isAuthError(error: AxiosError) {
  const status = error.response?.status;
  if (status === 401) {
    return true;
  }
  if (status !== 403) {
    return false;
  }
  // 后端只在鉴权失败时设置该头；业务 403（例如无更新可升级）不设置。
  const headers = error.response?.headers as Record<string, unknown> | undefined;
  return String(headers?.['x-auth-error'] ?? '') === '1';
}

function getResponseErrorMessage(error: AxiosError) {
  const status = error.response?.status;
  if (isAuthError(error)) {
    return '登录已失效，请重新登录';
  }
  if (status === 403) {
    return '没有权限访问该资源';
  }
  if (status === 500) {
    return '服务器内部错误';
  }
  if (error.code === 'ECONNABORTED' || error.code === 'ERR_NETWORK' || !error.response) {
    return '连接不到服务器';
  }
  return '请求失败';
}

function handleResponseError(error: AxiosError) {
  const status = error.response?.status;
  if (isAuthError(error)) {
    // 页面启动时会有若干未带 Token 的请求先返回 403；如果此时自动登录刚写入 Token，
    // 不能让这些旧请求把新 Token 清掉。只有请求确实带了 Token 才视为会话失效。
    const headers = error.config?.headers as any;
    const sentToken = Boolean(
      headers &&
      (typeof headers.get === 'function'
        ? headers.get('token') || headers.get('Authorization')
        : headers.token || headers.Authorization || headers.authorization),
    );
    if (sentToken) {
      try {
        localStorage.removeItem('t');
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
      } catch (e) {
        // ignore storage errors
      }
    }
  }

  if (status === 401 || status === 403 || status === 500 || !error.response) {
    console.error(getResponseErrorMessage(error));
  }

  return Promise.reject(error);
}

http.interceptors.request.use(config => {
  try {
    const token = localStorage.getItem('t');
    if (token) {
      setHeader(config, 'Authorization', token);
      setHeader(config, 'token', token);
    }
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
  } catch (e) {
    // ignore storage errors
  }

  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    config.headers = AxiosHeaders.from(config.headers);
    config.headers.setContentType(false);
  }

  return config;
});

http.interceptors.response.use(response => {
  if (response.status >= 200 && response.status < 300) {
    return response.data;
  }
  return Promise.reject(response);
}, handleResponseError);

export default function request<T = any>(
  method: HttpMethod,
  url: string,
  submitData?: any,
  ContentType: RequestContentType = 'json',
  config?: AxiosRequestConfig,
) {
  const reqParams: AxiosRequestConfig = {
    ...config,
    method,
    url,
  };

  if (method === 'get' || method === 'delete') {
    reqParams.params = submitData;
  } else {
    if (ContentType === 'formdata') {
      reqParams.data =
        submitData instanceof FormData
          ? submitData
          : toFormData((submitData ?? {}) as Record<string, unknown>);
      setHeader(reqParams, 'Content-Type', false);
    } else if (ContentType === 'form') {
      reqParams.data = submitData ? qs.stringify(submitData, { indices: false }) : submitData;
      setHeader(reqParams, 'Content-Type', 'application/x-www-form-urlencoded');
    } else {
      reqParams.data = submitData;
      setHeader(reqParams, 'Content-Type', 'application/json');
    }
  }

  return http.request<T, T>(reqParams);
}

export function createRequest(baseUrl: string) {
  return function <T = any>(
    method: HttpMethod,
    url: string,
    submitData?: any,
    ContentType: RequestContentType = 'json',
    config?: AxiosRequestConfig,
  ) {
    return request<T>(method, joinPath(baseUrl, url), submitData, ContentType, config);
  };
}
