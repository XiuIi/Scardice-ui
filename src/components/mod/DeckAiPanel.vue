<template>
  <div class="deck-ai-panel">
    <el-alert
      v-if="config?.configError"
      type="error"
      :closable="false"
      show-icon
      :title="config.configError" />

    <div class="deck-ai-status">
      <div class="deck-ai-status-main">
        <span class="deck-ai-status-label">当前模型</span>
        <template v-if="activePreset">
          <el-tag size="small" effect="plain">{{ activePreset.label }}</el-tag>
          <el-text size="small" class="deck-ai-muted">
            {{ activeProvider?.name }} / {{ activePreset.model }}
          </el-text>
        </template>
        <el-text v-else size="small" class="deck-ai-muted">还没有选择模型</el-text>
      </div>
      <div class="deck-ai-status-actions">
        <el-switch v-model="enabled" :loading="savingEnabled" @change="onToggleEnabled" />
        <el-text size="small" class="deck-ai-muted">{{ enabled ? '已启用' : '已关闭' }}</el-text>
        <el-button size="small" @click="openSettings">设置</el-button>
      </div>
    </div>

    <div class="deck-ai-layout">
      <section class="deck-ai-left">
        <el-card shadow="never" class="deck-ai-card">
          <template #header>
            <div class="deck-ai-card-header">
              <span>上传与预检</span>
              <el-text size="small" class="deck-ai-muted">本地能识别的格式不调用 AI</el-text>
            </div>
          </template>

          <el-upload
            drag
            :show-file-list="false"
            :before-upload="beforeUpload"
            :disabled="uploading">
            <div class="deck-ai-drop">
              <el-icon size="28"><upload-filled /></el-icon>
              <div class="deck-ai-drop-title">拖入或点击上传牌堆文件</div>
              <div class="deck-ai-drop-desc">
                支持单文件和 zip，最大 {{ maxUploadMB }}MB；也可以直接传 txt、md、csv 等非标准格式
              </div>
            </div>
          </el-upload>

          <div
            v-if="uploading"
            class="deck-ai-uploading"
            v-loading="true"
            element-loading-text="正在解包并预检"></div>

          <div v-if="currentJob" class="deck-ai-current">
            <div class="deck-ai-current-head">
              <el-text tag="b" class="deck-ai-current-name">{{ currentJob.sourceName }}</el-text>
              <el-tag size="small" effect="plain" :type="statusType(currentJob.status)">
                {{ statusLabel(currentJob.status) }}
              </el-tag>
            </div>
            <div class="deck-ai-meta">
              <el-text size="small" class="deck-ai-muted">
                {{ formatSize(currentJob.sourceSize) }} ·
                {{ currentJob.isZip ? '压缩包' : '单文件' }}
              </el-text>
              <el-text v-if="currentJob.encoding" size="small" class="deck-ai-muted">
                {{ currentJob.encoding }}{{ currentJob.converted ? '（已转 UTF-8）' : '' }}
              </el-text>
            </div>

            <template v-if="currentJob.status === 'ready'">
              <el-alert
                type="success"
                :closable="false"
                show-icon
                title="本地识别成功，不需要 AI" />
              <div v-if="currentJob.candidates.length > 1" class="deck-ai-field">
                <span class="deck-ai-field-label">候选文件</span>
                <el-radio-group
                  :model-value="currentJob.candidateIndex"
                  class="deck-ai-candidate-radio"
                  @change="value => onCandidateChange(Number(value))">
                  <el-radio
                    v-for="c in currentJob.candidates"
                    :key="c.index"
                    :value="c.index"
                    :disabled="c.tooLarge">
                    {{ candidateLabel(c) }}
                  </el-radio>
                </el-radio-group>
              </div>
              <div class="deck-ai-result">
                <el-text>
                  {{ currentJob.precheck?.selectedFormat }} · {{ currentJob.groups }} 组
                  {{ currentJob.items }} 条
                </el-text>
                <el-space wrap>
                  <el-button type="primary" @click="downloadResult(currentJob)"
                    >下载牌堆文件</el-button
                  >
                  <el-button type="danger" plain @click="deleteJob(currentJob)">删除</el-button>
                </el-space>
              </div>
              <div class="deck-ai-upload-hint">
                下载后请到「牌堆列表」上传，本页不会自动加入牌堆。
              </div>
            </template>

            <template v-else-if="currentJob.status === 'need_ai'">
              <el-alert
                type="warning"
                :closable="false"
                show-icon
                title="需要 AI 生成一次性解析器" />
              <div class="deck-ai-field">
                <span class="deck-ai-field-label">候选文件</span>
                <el-radio-group
                  :model-value="currentJob.candidateIndex"
                  class="deck-ai-candidate-radio"
                  @change="value => onCandidateChange(Number(value))">
                  <el-radio
                    v-for="c in currentJob.candidates"
                    :key="c.index"
                    :value="c.index"
                    :disabled="c.tooLarge">
                    {{ candidateLabel(c) }}
                  </el-radio>
                </el-radio-group>
              </div>
              <div class="deck-ai-sample">
                <el-text size="small" class="deck-ai-muted">
                  样例 {{ sampleKB }}KB · 模型 {{ activePreset?.label || '未选择' }}
                </el-text>
              </div>
              <div class="deck-ai-actions">
                <el-popconfirm
                  title="将把样例发送到模型服务，解析器在本地沙箱运行。继续吗？"
                  confirm-button-text="开始转换"
                  cancel-button-text="取消"
                  width="280"
                  @confirm="startConvert(currentJob)">
                  <template #reference>
                    <el-button
                      type="primary"
                      :disabled="!activePreset"
                      :loading="convertingCurrent">
                      开始转换
                    </el-button>
                  </template>
                </el-popconfirm>
                <el-button type="danger" plain @click="deleteJob(currentJob)">删除</el-button>
              </div>
              <div v-if="!activePreset" class="deck-ai-hint">先保存并选择一个模型</div>
            </template>

            <template v-else-if="currentJob.status === 'queued' || currentJob.status === 'running'">
              <div class="deck-ai-running">
                <el-text>{{ stageLabel(currentJob.stage) }}</el-text>
                <el-button size="small" @click="cancelJob(currentJob)">取消</el-button>
              </div>
            </template>

            <template v-else-if="currentJob.status === 'done'">
              <el-alert
                type="success"
                :closable="false"
                show-icon
                :title="`转换完成：${currentJob.groups} 组 ${currentJob.items} 条`" />
              <div class="deck-ai-actions">
                <el-button
                  v-if="currentJob.isZip"
                  type="primary"
                  @click="downloadBundle(currentJob)">
                  下载 .deck
                </el-button>
                <el-button
                  :type="currentJob.isZip ? 'default' : 'primary'"
                  @click="downloadResult(currentJob)">
                  下载牌堆文件
                </el-button>
                <el-button text @click="viewLog(currentJob)">查看日志</el-button>
              </div>
              <div class="deck-ai-metrics">
                <el-text size="small" class="deck-ai-muted">
                  <template v-if="currentJob.attempts">尝试 {{ currentJob.attempts }} 次</template>
                  <template v-if="currentJob.attempts"> · </template>
                  tokens {{ currentJob.tokensIn || 0 }}/{{ currentJob.tokensOut || 0 }}
                </el-text>
              </div>
              <div class="deck-ai-upload-hint">
                下载后请到「牌堆列表」上传，本页不会自动加入牌堆。
              </div>
            </template>

            <template v-else-if="currentJob.status === 'failed'">
              <el-alert
                type="error"
                :closable="false"
                show-icon
                :title="currentJob.error || '转换失败'" />
              <div class="deck-ai-actions">
                <el-button type="primary" @click="retryJob(currentJob)">重试</el-button>
                <el-button @click="viewLog(currentJob)">查看日志</el-button>
                <el-button type="danger" plain @click="deleteJob(currentJob)">删除</el-button>
              </div>
            </template>

            <template
              v-else-if="currentJob.status === 'cancelled' || currentJob.status === 'interrupted'">
              <el-alert
                class="deck-ai-muted"
                :closable="false"
                show-icon
                :title="currentJob.error || statusLabel(currentJob.status)" />
              <div class="deck-ai-actions">
                <el-button @click="retryJob(currentJob)">重试</el-button>
                <el-button type="danger" plain @click="deleteJob(currentJob)">删除</el-button>
              </div>
            </template>

            <el-collapse v-if="currentJob.precheck?.attempts?.length" class="deck-ai-report">
              <el-collapse-item title="查看预检报告" name="report">
                <div
                  v-for="attempt in currentJob.precheck.attempts"
                  :key="attempt.format"
                  class="deck-ai-attempt">
                  <el-tag size="small" :type="attempt.ok ? 'success' : 'info'" effect="plain">
                    {{ attempt.format }}
                  </el-tag>
                  <el-text size="small">
                    {{ attempt.ok ? `${attempt.groups} 组 ${attempt.items} 条` : attempt.err }}
                  </el-text>
                </div>
                <div v-if="currentJob.precheck.warnings?.length" class="deck-ai-warnings">
                  <el-text
                    v-for="warning in currentJob.precheck.warnings"
                    :key="warning"
                    size="small"
                    type="warning">
                    {{ warning }}
                  </el-text>
                </div>
              </el-collapse-item>
            </el-collapse>
          </div>
        </el-card>

        <div class="tip deck-ai-tip">
          <el-text tag="p">
            本地能识别的 json/yaml/toml 牌堆不会调用 AI，不产生费用。需要 AI 时，样例最多
            {{ maxSampleKB }}KB 会发送到你选择的模型服务。
          </el-text>
          <el-text tag="p" class="deck-ai-muted" size="small">
            解析器在本地子进程沙箱运行，不写 data/decks；结果需要手动上传到牌堆列表{{
              miaoSuffix
            }}。
          </el-text>
        </div>
      </section>

      <section class="deck-ai-right">
        <el-card shadow="never" class="deck-ai-card">
          <template #header>
            <div class="deck-ai-card-header">
              <span>转换任务</span>
              <el-button size="small" :icon="Refresh" :loading="jobsLoading" @click="refreshJobs()">
                刷新
              </el-button>
            </div>
          </template>

          <el-empty
            v-if="!jobs.length"
            :description="`还没有转换任务。上传一个牌堆文件开始${miaoSuffix}。`"
            :image-size="52" />
          <div v-else class="deck-ai-jobs">
            <div
              v-for="job in jobs"
              :key="job.id"
              class="deck-ai-job"
              :class="{ active: currentJob?.id === job.id }"
              @click="selectJob(job)">
              <div class="deck-ai-job-head">
                <el-text tag="b" class="deck-ai-job-name">{{ job.sourceName }}</el-text>
                <el-tag size="small" effect="plain" :type="statusType(job.status)">
                  {{ statusLabel(job.status) }}
                </el-tag>
              </div>
              <div class="deck-ai-job-meta">
                <el-text size="small" class="deck-ai-muted">
                  {{ job.model?.presetLabel || job.model?.model || '未指定模型' }}
                </el-text>
                <el-text v-if="job.groups" size="small" class="deck-ai-muted">
                  {{ job.groups }} 组 {{ job.items }} 条
                </el-text>
                <el-text
                  v-if="job.status === 'running' && job.stage"
                  size="small"
                  class="deck-ai-muted">
                  {{ stageLabel(job.stage) }}
                </el-text>
                <el-text v-if="job.attempts" size="small" class="deck-ai-muted">
                  尝试 {{ job.attempts }} 次
                </el-text>
                <el-text v-if="job.tokensIn || job.tokensOut" size="small" class="deck-ai-muted">
                  tokens {{ job.tokensIn || 0 }}/{{ job.tokensOut || 0 }}
                </el-text>
                <el-text size="small" class="deck-ai-muted">{{
                  formatTime(job.createdAt)
                }}</el-text>
              </div>
              <div v-if="job.error" class="deck-ai-job-error">{{ job.error }}</div>
              <div class="deck-ai-job-actions" @click.stop>
                <el-button
                  v-if="job.status === 'ready'"
                  size="small"
                  type="primary"
                  @click="downloadResult(job)">
                  下载
                </el-button>
                <el-button
                  v-if="job.status === 'need_ai'"
                  size="small"
                  type="primary"
                  :disabled="!activePreset"
                  @click="startConvertById(job)">
                  开始转换
                </el-button>
                <el-button
                  v-if="job.status === 'queued' || job.status === 'running'"
                  size="small"
                  @click="cancelJobById(job)">
                  取消
                </el-button>
                <el-button
                  v-if="job.status === 'done' && job.isZip"
                  size="small"
                  type="primary"
                  @click="downloadBundle(job)">
                  下载 .deck
                </el-button>
                <el-button v-if="job.status === 'done'" size="small" @click="downloadResult(job)">
                  下载文件
                </el-button>
                <el-button
                  v-if="['failed', 'cancelled', 'interrupted'].includes(job.status)"
                  size="small"
                  @click="retryJobById(job)">
                  重试
                </el-button>
                <el-button
                  v-if="job.status !== 'running'"
                  size="small"
                  type="danger"
                  plain
                  @click="deleteJobById(job)">
                  删除
                </el-button>
              </div>
            </div>
          </div>
        </el-card>
      </section>
    </div>

    <el-drawer v-model="settingsVisible" title="AI 转换设置" :size="drawerSize">
      <div class="deck-ai-settings">
        <section class="deck-ai-settings-section">
          <div class="deck-ai-section-title">连接</div>
          <el-form label-position="top" size="small">
            <el-form-item label="已有连接">
              <el-select
                :model-value="providerId"
                placeholder="新建连接"
                clearable
                class="deck-ai-full"
                @change="onProviderChange">
                <el-option
                  v-for="item in config?.providers"
                  :key="item.id"
                  :label="item.name"
                  :value="item.id" />
              </el-select>
            </el-form-item>
            <el-form-item label="名称">
              <el-input v-model="draft.name" maxlength="64" placeholder="例如 DeepSeek" />
            </el-form-item>
            <el-form-item label="服务地址">
              <el-input v-model="draft.baseUrl" placeholder="https://api.deepseek.com/v1" />
              <div class="deck-ai-form-hint">填写到 /v1 为止；只写域名会自动补 /v1。</div>
            </el-form-item>
            <el-form-item label="协议">
              <el-radio-group v-model="draft.apiFormat">
                <el-radio-button value="openai">OpenAI 兼容</el-radio-button>
                <el-radio-button value="anthropic">Anthropic</el-radio-button>
              </el-radio-group>
            </el-form-item>
            <el-form-item label="API Key">
              <el-input
                v-model="draft.apiKey"
                type="password"
                show-password
                :placeholder="provider?.hasKey ? '已保存，留空不修改' : '本地模型可留空'" />
            </el-form-item>
            <el-form-item label="超时（秒）">
              <el-input-number v-model="draft.timeoutSec" :min="5" :max="600" />
            </el-form-item>
          </el-form>
          <div class="deck-ai-settings-actions">
            <el-button type="primary" @click="saveProvider">保存连接</el-button>
            <el-button
              :disabled="!providerId || hasUnsavedDraft"
              :loading="testing"
              @click="testProvider">
              测试连接
            </el-button>
            <el-button
              :disabled="!providerId || hasUnsavedDraft"
              :loading="modelsLoading"
              @click="fetchModels">
              拉取模型
            </el-button>
            <el-button v-if="provider?.hasKey" type="danger" plain @click="clearKey">
              清空 Key
            </el-button>
            <el-button v-if="providerId" type="danger" plain @click="removeProvider">
              删除连接
            </el-button>
          </div>
          <div v-if="hasUnsavedDraft" class="deck-ai-form-hint">
            有未保存的修改，测试、拉取模型和保存模型暂不可用。先保存连接。
          </div>
        </section>

        <section class="deck-ai-settings-section">
          <div class="deck-ai-section-title">模型</div>
          <div class="deck-ai-current-model">
            <el-text size="small" class="deck-ai-muted">当前使用</el-text>
            <el-text>
              {{
                activePreset
                  ? `${activePreset.label}（${activeProvider?.name} / ${activePreset.model}）`
                  : '未选择模型'
              }}
            </el-text>
          </div>
          <el-form label-position="top" size="small">
            <el-form-item label="模型">
              <el-select
                v-model="modelInput"
                filterable
                allow-create
                default-first-option
                placeholder="选择或输入模型名"
                class="deck-ai-full">
                <el-option v-for="item in models" :key="item" :label="item" :value="item" />
              </el-select>
              <div v-if="modelsFetchedAt" class="deck-ai-form-hint">
                上次更新：{{ formatTime(modelsFetchedAt) }}
              </div>
            </el-form-item>
          </el-form>
          <div class="deck-ai-settings-actions">
            <el-button
              type="primary"
              :disabled="!providerId || !modelInput.trim() || hasUnsavedDraft"
              @click="savePreset">
              保存并设为当前
            </el-button>
          </div>
          <div v-if="config?.presets.length" class="deck-ai-preset-list">
            <div v-for="preset in config.presets" :key="preset.id" class="deck-ai-preset">
              <div class="deck-ai-preset-main">
                <el-text tag="b">{{ preset.label }}</el-text>
                <el-text size="small" class="deck-ai-muted">
                  {{ providerName(preset.providerId) }} / {{ preset.model }}
                </el-text>
              </div>
              <div class="deck-ai-preset-actions">
                <el-tag
                  v-if="config.activePresetId === preset.id"
                  size="small"
                  effect="plain"
                  type="success">
                  当前
                </el-tag>
                <el-button v-else size="small" text @click="activatePreset(preset.id)">
                  设为当前
                </el-button>
                <el-button size="small" text type="danger" @click="removePreset(preset.id)">
                  删除
                </el-button>
              </div>
            </div>
          </div>
        </section>

        <div class="deck-ai-settings-actions">
          <el-button text @click="viewPrompt">查看当前提示词</el-button>
        </div>

        <el-collapse>
          <el-collapse-item title="高级限制（只读）" name="limits">
            <el-descriptions v-if="config" :column="2" size="small" border>
              <el-descriptions-item label="上传上限"
                >{{ config.limits.maxUploadMB }} MB</el-descriptions-item
              >
              <el-descriptions-item label="解压上限"
                >{{ config.limits.maxExtractedMB }} MB</el-descriptions-item
              >
              <el-descriptions-item label="源文本上限"
                >{{ config.limits.maxSourceKB }} KB</el-descriptions-item
              >
              <el-descriptions-item label="样例上限"
                >{{ config.limits.maxSampleKB }} KB</el-descriptions-item
              >
              <el-descriptions-item label="解析器超时"
                >{{ config.limits.parserTimeoutSec }} 秒</el-descriptions-item
              >
              <el-descriptions-item label="任务超时"
                >{{ config.limits.jobTimeoutSec }} 秒</el-descriptions-item
              >
            </el-descriptions>
          </el-collapse-item>
        </el-collapse>
      </div>
    </el-drawer>

    <el-dialog v-model="viewerVisible" :title="viewerTitle" width="min(760px, 92vw)">
      <pre class="deck-ai-log">{{ viewerText || '暂无日志' }}</pre>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { Refresh, UploadFilled } from '@element-plus/icons-vue';
import type { UploadRawFile } from 'element-plus/es/components/upload/src/upload.mjs';
import dayjs from 'dayjs';
import { useWindowSize } from '@vueuse/core';
import {
  activateDeckAIPreset,
  cancelDeckAIJob,
  clearDeckAIProviderKey,
  convertDeckAIJob,
  deleteDeckAIJob,
  deleteDeckAIPreset,
  deleteDeckAIProvider,
  getDeckAIConfig,
  getDeckAIJob,
  getDeckAIJobBundle,
  getDeckAIJobFile,
  getDeckAIPrompt,
  getDeckAIProviderModels,
  importDeckAIFile,
  listDeckAIJobs,
  retryDeckAIJob,
  selectDeckAIJobCandidate,
  setDeckAIEnabled,
  testDeckAIProvider,
  upsertDeckAIPreset,
  upsertDeckAIProvider,
  unwrapDeckAIConfig,
  unwrapDeckAIJob,
} from '~/api/deck/ai';
import type {
  DeckAICandidate,
  DeckAIConfigView,
  DeckAIJobMeta,
  DeckAIJobSummary,
  DeckAIProviderView,
  DeckAIPreset,
} from '~/api/deck/ai';
import { useMiaoText } from '~/utils/ui-beautify';

const { width } = useWindowSize();
const { miaoSuffix, withMiao } = useMiaoText();
const drawerSize = computed(() => (width.value < 750 ? '100%' : '520px'));

const config = ref<DeckAIConfigView>();
const jobs = ref<DeckAIJobSummary[]>([]);
const currentJob = ref<DeckAIJobMeta>();
const uploading = ref(false);
const jobsLoading = ref(false);
const convertingCurrent = ref(false);
const enabled = ref(true);
const savingEnabled = ref(false);

const settingsVisible = ref(false);
const providerId = ref('');
const draft = reactive({
  name: '',
  baseUrl: '',
  apiKey: '',
  apiFormat: 'openai' as 'openai' | 'anthropic',
  timeoutSec: 120,
});
const modelInput = ref('');
const models = ref<string[]>([]);
const modelsFetchedAt = ref('');
const modelsLoading = ref(false);
const testing = ref(false);

const viewerVisible = ref(false);
const viewerTitle = ref('');
const viewerText = ref('');

let pollTimer: ReturnType<typeof setInterval> | undefined;

const activePreset = computed<DeckAIPreset | undefined>(() =>
  config.value?.presets.find(item => item.id === config.value?.activePresetId),
);
const activeProvider = computed<DeckAIProviderView | undefined>(() =>
  config.value?.providers.find(item => item.id === activePreset.value?.providerId),
);
const provider = computed<DeckAIProviderView | undefined>(() =>
  config.value?.providers.find(item => item.id === providerId.value),
);
const hasUnsavedDraft = computed(() => {
  const current = provider.value;
  if (!current) {
    return !!(draft.name || draft.baseUrl || draft.apiKey);
  }
  return (
    draft.name !== current.name ||
    draft.baseUrl !== current.baseUrl ||
    draft.apiFormat !== current.apiFormat ||
    draft.timeoutSec !== current.timeoutSec ||
    draft.apiKey !== ''
  );
});
const currentCandidate = computed<DeckAICandidate | undefined>(() =>
  currentJob.value?.candidates.find(item => item.index === currentJob.value?.candidateIndex),
);
const maxUploadMB = computed(() => config.value?.limits.maxUploadMB || 32);
const maxSampleKB = computed(() => config.value?.limits.maxSampleKB || 32);
const sampleKB = computed(() =>
  Math.min(maxSampleKB.value, Math.max(1, Math.ceil((currentCandidate.value?.size || 0) / 1024))),
);

const statusMap: Record<
  string,
  { label: string; type: 'primary' | 'success' | 'warning' | 'danger' | 'info' }
> = {
  ready: { label: '本地已识别', type: 'success' },
  need_ai: { label: '需要 AI', type: 'warning' },
  queued: { label: '排队中', type: 'info' },
  running: { label: '转换中', type: 'primary' },
  done: { label: '已完成', type: 'success' },
  failed: { label: '失败', type: 'danger' },
  cancelled: { label: '已取消', type: 'info' },
  interrupted: { label: '已中断', type: 'info' },
};

const stageMap: Record<string, string> = {
  calling_model: '调用模型',
  running_parser: '执行解析器',
  validating: '校验结果',
};

function statusLabel(status: string) {
  return statusMap[status]?.label || status;
}

function statusType(status: string) {
  return statusMap[status]?.type || 'info';
}

function stageLabel(stage?: string) {
  return stageMap[stage || ''] || '转换中';
}

function formatSize(bytes?: number) {
  if (!bytes) {
    return '0 B';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function formatTime(value?: string) {
  if (!value) {
    return '-';
  }
  return dayjs(value).format('MM-DD HH:mm');
}

function candidateLabel(candidate: DeckAICandidate) {
  return `${candidate.name}（${formatSize(candidate.size)}）`;
}

function providerName(id: string) {
  return config.value?.providers.find(item => item.id === id)?.name || '已删除的连接';
}

function errorMessage(err: unknown) {
  if (typeof err === 'string') {
    return err;
  }
  if (err && typeof err === 'object') {
    const value = err as {
      err?: string;
      message?: string;
      response?: { data?: { err?: string } };
    };
    return value.response?.data?.err || value.err || value.message || '操作失败';
  }
  return '操作失败';
}

function applyConfig(next: DeckAIConfigView) {
  config.value = next;
  enabled.value = next.enabled;
}

async function refreshConfig() {
  applyConfig(await getDeckAIConfig());
}

async function refreshJobs(ensure = true) {
  jobsLoading.value = true;
  try {
    const result = await listDeckAIJobs();
    jobs.value = result.jobs || [];
  } catch (err) {
    ElMessage.error(errorMessage(err));
  } finally {
    jobsLoading.value = false;
  }
  if (ensure) {
    ensurePolling();
  }
}

async function refreshCurrentJob() {
  if (!currentJob.value) {
    return;
  }
  try {
    const result = await getDeckAIJob(currentJob.value.id);
    if (result.result) {
      currentJob.value = result.job;
    }
  } catch {
    // 任务可能已被删除，列表刷新会处理。
  }
}

function ensurePolling() {
  const active = jobs.value.some(job => job.status === 'queued' || job.status === 'running');
  if (active && !pollTimer) {
    pollTimer = setInterval(async () => {
      await refreshJobs(false);
      await refreshCurrentJob();
      ensurePolling();
    }, 2000);
  }
  if (!active && pollTimer) {
    clearInterval(pollTimer);
    pollTimer = undefined;
  }
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = undefined;
  }
}

async function beforeUpload(file: UploadRawFile) {
  if (uploading.value) {
    return false;
  }
  uploading.value = true;
  try {
    const response = await importDeckAIFile(file);
    const job = unwrapDeckAIJob(response);
    currentJob.value = job;
    await refreshJobs();
    ElMessage.success(job.status === 'ready' ? '本地识别成功' : '已导入，等待 AI 转换');
  } catch (err) {
    ElMessage.error(errorMessage(err));
  } finally {
    uploading.value = false;
  }
  return false;
}

async function selectJob(job: DeckAIJobSummary) {
  try {
    const response = await getDeckAIJob(job.id);
    if (response.result) {
      currentJob.value = response.job;
    }
  } catch (err) {
    ElMessage.error(errorMessage(err));
  }
}

async function onCandidateChange(index: number) {
  if (!currentJob.value) {
    return;
  }
  try {
    const response = await selectDeckAIJobCandidate(currentJob.value.id, index);
    currentJob.value = unwrapDeckAIJob(response);
    await refreshJobs(false);
    ElMessage.success('已切换候选');
  } catch (err) {
    ElMessage.error(errorMessage(err));
  }
}

async function startConvert(job: DeckAIJobMeta) {
  convertingCurrent.value = true;
  try {
    const response = await convertDeckAIJob(job.id);
    currentJob.value = unwrapDeckAIJob(response);
    await refreshJobs();
    ElMessage.success('已加入转换队列');
  } catch (err) {
    ElMessage.error(errorMessage(err));
  } finally {
    convertingCurrent.value = false;
  }
}

async function startConvertById(job: DeckAIJobSummary) {
  try {
    const response = await convertDeckAIJob(job.id);
    currentJob.value = unwrapDeckAIJob(response);
    await refreshJobs();
  } catch (err) {
    ElMessage.error(errorMessage(err));
  }
}

async function cancelJob(job: DeckAIJobMeta) {
  try {
    const response = await cancelDeckAIJob(job.id);
    currentJob.value = unwrapDeckAIJob(response);
    await refreshJobs();
    ElMessage.success('已取消');
  } catch (err) {
    ElMessage.error(errorMessage(err));
  }
}

async function cancelJobById(job: DeckAIJobSummary) {
  try {
    await cancelDeckAIJob(job.id);
    if (currentJob.value?.id === job.id) {
      await refreshCurrentJob();
    }
    await refreshJobs();
  } catch (err) {
    ElMessage.error(errorMessage(err));
  }
}

async function retryJob(job: DeckAIJobMeta) {
  try {
    const response = await retryDeckAIJob(job.id);
    currentJob.value = unwrapDeckAIJob(response);
    await refreshJobs();
    ElMessage.success('已加入队列');
  } catch (err) {
    ElMessage.error(errorMessage(err));
  }
}

async function retryJobById(job: DeckAIJobSummary) {
  try {
    const response = await retryDeckAIJob(job.id);
    currentJob.value = unwrapDeckAIJob(response);
    await refreshJobs();
  } catch (err) {
    ElMessage.error(errorMessage(err));
  }
}

async function deleteJob(job: DeckAIJobMeta) {
  try {
    await ElMessageBox.confirm(`删除任务「${job.sourceName}」？`, '删除任务', {
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      type: 'warning',
    });
    await deleteDeckAIJob(job.id);
    if (currentJob.value?.id === job.id) {
      currentJob.value = undefined;
    }
    await refreshJobs();
    ElMessage.success('已删除');
  } catch (err) {
    if (err !== 'cancel' && err !== 'close') {
      ElMessage.error(errorMessage(err));
    }
  }
}

async function deleteJobById(job: DeckAIJobSummary) {
  try {
    await ElMessageBox.confirm(`删除任务「${job.sourceName}」？`, '删除任务', {
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      type: 'warning',
    });
    await deleteDeckAIJob(job.id);
    if (currentJob.value?.id === job.id) {
      currentJob.value = undefined;
    }
    await refreshJobs();
  } catch (err) {
    if (err !== 'cancel' && err !== 'close') {
      ElMessage.error(errorMessage(err));
    }
  }
}

function downloadName(job: { id: string; resultName?: string; resultExt?: string }, ext?: string) {
  const resultExt = ext || job.resultExt || '.json';
  const base = (job.resultName || 'deck').replace(/\.[^.]+$/, '') || 'deck';
  return `${base}-ai-${dayjs().format('YYYYMMDD-HHmmss')}-${job.id.slice(0, 8)}${resultExt}`;
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function downloadResult(job: { id: string; resultName?: string; resultExt?: string }) {
  try {
    const blob = await getDeckAIJobFile(job.id, 'result', true);
    saveBlob(blob, downloadName(job));
    ElMessage.success(`${withMiao('已开始下载，请到「牌堆列表」上传')}。`);
  } catch (err) {
    ElMessage.error(errorMessage(err));
  }
}

async function downloadBundle(job: {
  id: string;
  isZip?: boolean;
  resultName?: string;
  resultExt?: string;
}) {
  try {
    if (job.isZip === false) {
      // 单文件任务没有 .deck 包，退回按 resultExt 下载原始结果。
      const blob = await getDeckAIJobFile(job.id, 'result', true);
      saveBlob(blob, downloadName(job));
      ElMessage.success(`${withMiao('已开始下载，请到「牌堆列表」上传')}。`);
      return;
    }
    const blob = await getDeckAIJobBundle(job.id);
    const base = (job.resultName || 'deck').replace(/\.[^.]+$/, '') || 'deck';
    saveBlob(blob, `${base}-ai-${dayjs().format('YYYYMMDD-HHmmss')}-${job.id.slice(0, 8)}.deck`);
    ElMessage.success(`${withMiao('已开始下载，请到「牌堆列表」上传')}。`);
  } catch (err) {
    ElMessage.error(errorMessage(err));
  }
}

async function viewPrompt() {
  try {
    const prompt = await getDeckAIPrompt();
    viewerTitle.value = `AI 转换提示词（${prompt.version}）`;
    viewerText.value = prompt.text;
    viewerVisible.value = true;
  } catch (err) {
    ElMessage.error(errorMessage(err));
  }
}

async function viewLog(job: { id: string; sourceName: string }) {
  try {
    const blob = await getDeckAIJobFile(job.id, 'log');
    viewerText.value = await blob.text();
    viewerTitle.value = `${job.sourceName} 的转换日志`;
    viewerVisible.value = true;
  } catch (err) {
    ElMessage.error(errorMessage(err));
  }
}

async function onToggleEnabled(value: boolean | string | number) {
  savingEnabled.value = true;
  try {
    const response = await setDeckAIEnabled(Boolean(value));
    applyConfig(unwrapDeckAIConfig(response));
    ElMessage.success(value ? '已启用' : '已关闭');
  } catch (err) {
    enabled.value = !value;
    ElMessage.error(errorMessage(err));
  } finally {
    savingEnabled.value = false;
  }
}

function openSettings() {
  settingsVisible.value = true;
  const target = activePreset.value?.providerId || config.value?.providers[0]?.id || '';
  providerId.value = target;
  loadDraft();
  modelInput.value =
    activePreset.value && activePreset.value.providerId === target ? activePreset.value.model : '';
}

function loadDraft() {
  const current = provider.value;
  if (!current) {
    draft.name = '';
    draft.baseUrl = '';
    draft.apiKey = '';
    draft.apiFormat = 'openai';
    draft.timeoutSec = 120;
    models.value = [];
    modelsFetchedAt.value = '';
    return;
  }
  draft.name = current.name;
  draft.baseUrl = current.baseUrl;
  draft.apiKey = '';
  draft.apiFormat = current.apiFormat;
  draft.timeoutSec = current.timeoutSec;
  models.value = current.modelsCache?.items || [];
  modelsFetchedAt.value = current.modelsCache?.fetchedAt || '';
}

async function onProviderChange(next: string) {
  if (providerId.value && draft.apiKey && next !== providerId.value) {
    try {
      await ElMessageBox.confirm('切换连接会放弃未保存的 Key，继续吗？', '切换连接', {
        confirmButtonText: '继续',
        cancelButtonText: '取消',
        type: 'warning',
      });
    } catch {
      return;
    }
  }
  providerId.value = next || '';
  loadDraft();
  modelInput.value =
    activePreset.value && activePreset.value.providerId === providerId.value
      ? activePreset.value.model
      : '';
}

async function saveProvider() {
  if (!draft.name.trim() || !draft.baseUrl.trim()) {
    ElMessage.error('请填写连接名称和服务地址');
    return;
  }
  try {
    const response = await upsertDeckAIProvider({
      id: providerId.value || undefined,
      name: draft.name.trim(),
      baseUrl: draft.baseUrl.trim(),
      apiKey: draft.apiKey.trim() || undefined,
      apiFormat: draft.apiFormat,
      timeoutSec: draft.timeoutSec,
    });
    applyConfig(unwrapDeckAIConfig(response));
    if (!providerId.value) {
      const providers = config.value?.providers || [];
      const created = providers[providers.length - 1];
      if (created) {
        providerId.value = created.id;
      }
    }
    loadDraft();
    ElMessage.success('连接已保存');
  } catch (err) {
    ElMessage.error(errorMessage(err));
  }
}

async function testProvider() {
  if (!providerId.value) {
    return;
  }
  testing.value = true;
  try {
    const response = await testDeckAIProvider(providerId.value);
    if (!response.result) {
      throw new Error(response.err || '测试失败');
    }
    applyConfig(response.config);
    models.value = response.models.items;
    modelsFetchedAt.value = response.models.fetchedAt;
    ElMessage.success(`连接成功，返回 ${response.models.items.length} 个模型`);
  } catch (err) {
    ElMessage.error(errorMessage(err));
  } finally {
    testing.value = false;
  }
}

async function fetchModels() {
  if (!providerId.value) {
    return;
  }
  modelsLoading.value = true;
  try {
    const result = await getDeckAIProviderModels(providerId.value, true);
    if ('err' in result && result.err) {
      throw new Error(result.err);
    }
    models.value = result.items;
    modelsFetchedAt.value = result.fetchedAt;
    await refreshConfig();
    ElMessage.success(`已更新 ${result.items.length} 个模型`);
  } catch (err) {
    ElMessage.error(errorMessage(err));
  } finally {
    modelsLoading.value = false;
  }
}

async function clearKey() {
  if (!providerId.value) {
    return;
  }
  try {
    await ElMessageBox.confirm('清空这个连接的 API Key？', '清空 Key', {
      confirmButtonText: '清空',
      cancelButtonText: '取消',
      type: 'warning',
    });
    const response = await clearDeckAIProviderKey(providerId.value);
    applyConfig(unwrapDeckAIConfig(response));
    loadDraft();
    ElMessage.success('Key 已清空');
  } catch (err) {
    if (err !== 'cancel' && err !== 'close') {
      ElMessage.error(errorMessage(err));
    }
  }
}

async function removeProvider() {
  if (!providerId.value) {
    return;
  }
  try {
    await ElMessageBox.confirm('删除这个连接？仍被模型引用时会拒绝删除。', '删除连接', {
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      type: 'warning',
    });
    const response = await deleteDeckAIProvider(providerId.value);
    applyConfig(unwrapDeckAIConfig(response));
    providerId.value = '';
    loadDraft();
    ElMessage.success('连接已删除');
  } catch (err) {
    if (err !== 'cancel' && err !== 'close') {
      ElMessage.error(errorMessage(err));
    }
  }
}

async function savePreset() {
  if (!providerId.value || !modelInput.value.trim()) {
    ElMessage.error('请选择或输入模型名');
    return;
  }
  try {
    const response = await upsertDeckAIPreset({
      providerId: providerId.value,
      model: modelInput.value.trim(),
      label: modelInput.value.trim(),
      activate: true,
    });
    applyConfig(unwrapDeckAIConfig(response));
    ElMessage.success('模型已保存并设为当前');
  } catch (err) {
    ElMessage.error(errorMessage(err));
  }
}

async function activatePreset(id: string) {
  try {
    const response = await activateDeckAIPreset(id);
    applyConfig(unwrapDeckAIConfig(response));
    ElMessage.success('已切换当前模型');
  } catch (err) {
    ElMessage.error(errorMessage(err));
  }
}

async function removePreset(id: string) {
  try {
    const response = await deleteDeckAIPreset(id);
    applyConfig(unwrapDeckAIConfig(response));
    if (config.value?.activePresetId === '') {
      ElMessage.warning('当前模型已清空，请重新选择');
    } else {
      ElMessage.success('模型已删除');
    }
  } catch (err) {
    ElMessage.error(errorMessage(err));
  }
}

onMounted(async () => {
  try {
    await refreshConfig();
    await refreshJobs(false);
    if (jobs.value.length) {
      await selectJob(jobs.value[0]);
    }
  } catch (err) {
    ElMessage.error(errorMessage(err));
  }
  ensurePolling();
});

onUnmounted(stopPolling);
</script>

<style scoped>
.deck-ai-panel {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.deck-ai-muted {
  color: var(--seal-text-muted);
}

.deck-ai-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
  padding: 0.7rem 0.9rem;
  border: 1px solid var(--seal-border-color-light);
  border-radius: 8px;
  background: var(--seal-surface-soft);
}

.deck-ai-status-main,
.deck-ai-status-actions {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
}

.deck-ai-status-label {
  color: var(--seal-text-secondary);
  font-size: 0.85rem;
}

.deck-ai-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.85rem;
  align-items: start;
}

@media (min-width: 900px) {
  .deck-ai-layout {
    grid-template-columns: 420px minmax(0, 1fr);
  }
}

.deck-ai-card {
  --el-card-bg-color: var(--seal-panel-bg);
}

.deck-ai-card :deep(.el-card__header) {
  padding: 0.7rem 0.9rem;
}

.deck-ai-card :deep(.el-card__body) {
  padding: 0.9rem;
}

.deck-ai-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  flex-wrap: wrap;
}

.deck-ai-drop {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.35rem;
  padding: 1rem 0.5rem;
  color: var(--seal-text-regular);
}

.deck-ai-drop-title {
  font-weight: 600;
  color: var(--seal-text-color);
}

.deck-ai-drop-desc {
  font-size: 0.78rem;
  color: var(--seal-text-muted);
  line-height: 1.5;
}

.deck-ai-uploading {
  height: 2.5rem;
}

.deck-ai-current {
  margin-top: 0.85rem;
  padding-top: 0.85rem;
  border-top: 1px solid var(--seal-border-color-light);
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.deck-ai-current-head,
.deck-ai-job-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
}

.deck-ai-current-name,
.deck-ai-job-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.deck-ai-meta,
.deck-ai-job-meta {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
}

.deck-ai-result,
.deck-ai-running,
.deck-ai-actions,
.deck-ai-settings-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.deck-ai-result {
  justify-content: space-between;
}

.deck-ai-upload-hint {
  font-size: 0.78rem;
  color: var(--el-color-warning);
  line-height: 1.5;
}

.deck-ai-field {
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;
  flex-wrap: wrap;
}

.deck-ai-field-label {
  font-size: 0.82rem;
  color: var(--seal-text-secondary);
  white-space: nowrap;
  line-height: 1.8;
}

.deck-ai-candidate-radio {
  display: flex;
  flex: 1;
  min-width: 0;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.15rem;
}

.deck-ai-candidate-radio :deep(.el-radio) {
  height: auto;
  margin-right: 0;
  white-space: normal;
  align-items: flex-start;
}

.deck-ai-candidate-radio :deep(.el-radio__label) {
  line-height: 1.5;
  word-break: break-all;
}

.deck-ai-metrics {
  font-size: 0.78rem;
  color: var(--seal-text-muted);
}

.deck-ai-sample,
.deck-ai-hint,
.deck-ai-form-hint {
  font-size: 0.78rem;
  color: var(--seal-text-muted);
  line-height: 1.5;
}

.deck-ai-report {
  margin-top: 0.2rem;
}

.deck-ai-attempt {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  padding: 0.2rem 0;
}

.deck-ai-warnings {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin-top: 0.4rem;
}

.deck-ai-tip {
  margin: 0;
}

.deck-ai-jobs {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  max-height: 560px;
  overflow-y: auto;
}

.deck-ai-job {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  padding: 0.75rem 0.8rem;
  border: 1px solid var(--seal-border-color-light);
  border-radius: 8px;
  background: var(--seal-surface-bg);
  cursor: pointer;
}

.deck-ai-job:hover {
  border-color: var(--el-color-primary-light-7);
}

.deck-ai-job.active {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.deck-ai-job-error {
  font-size: 0.78rem;
  color: var(--el-color-danger);
  line-height: 1.5;
  word-break: break-word;
}

.deck-ai-job-actions {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  flex-wrap: wrap;
}

.deck-ai-settings {
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
}

.deck-ai-settings-section {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.deck-ai-section-title {
  font-weight: 700;
  color: var(--seal-text-color);
}

.deck-ai-full {
  width: 100%;
}

.deck-ai-current-model {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  padding: 0.55rem 0.7rem;
  border-radius: 8px;
  background: var(--seal-surface-soft);
}

.deck-ai-preset-list {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  margin-top: 0.4rem;
}

.deck-ai-preset {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  padding: 0.55rem 0.65rem;
  border: 1px solid var(--seal-border-color-light);
  border-radius: 8px;
}

.deck-ai-preset-main {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
}

.deck-ai-preset-actions {
  display: flex;
  align-items: center;
  gap: 0.3rem;
  flex-wrap: wrap;
}

.deck-ai-log {
  max-height: 60vh;
  overflow: auto;
  margin: 0;
  padding: 0.8rem;
  border-radius: 8px;
  background: var(--seal-code-bg);
  color: var(--seal-text-regular);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.78rem;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
}

@media (max-width: 750px) {
  .deck-ai-result {
    align-items: flex-start;
    flex-direction: column;
  }

  .deck-ai-running {
    justify-content: space-between;
  }

  .deck-ai-jobs {
    max-height: none;
  }

  .deck-ai-preset {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
