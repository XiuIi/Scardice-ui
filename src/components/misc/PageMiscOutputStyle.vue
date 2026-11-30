<template>
  <header class="page-header">
    <h2>发言风格</h2>
    <el-space>
      <el-switch
        v-model="config.enable"
        active-text="启用"
        inactive-text="关闭"
        :disabled="!configLoaded" />
      <el-button
        type="primary"
        :icon="DocumentChecked"
        :loading="saving"
        :disabled="!configLoaded"
        @click="save">
        保存设置
      </el-button>
    </el-space>
  </header>

  <div class="tip">
    <el-text tag="p" strong>本页仅处理骰子发出的文本。</el-text>
    <el-text tag="p" type="info" size="small">
      敏感信息隐藏采用局部替换：命中内容显示为
      [已隐藏]，消息其余部分正常发送。调试审计仅保存在内存，最多 100 条，重启后清空。
    </el-text>
  </div>

  <el-form v-loading="loading" label-width="150px" class="output-style-form">
    <h3>文本处理</h3>
    <el-form-item label="去除表情符号">
      <el-switch v-model="config.stripEmoji" />
      <el-text type="info" size="small" class="output-style-hint">
        删除消息中的 emoji；保留 ★、☆ 等普通装饰符号。
      </el-text>
    </el-form-item>
    <el-form-item label="统一后缀">
      <el-input
        v-model="config.replySuffix"
        maxlength="50"
        show-word-limit
        placeholder="例如：——余烬"
        class="output-style-input" />
      <el-text type="info" size="small" class="output-style-hint">
        追加到所有发出文本的末尾；建议以空格或换行开头。
      </el-text>
    </el-form-item>

    <h3>敏感信息隐藏</h3>
    <el-form-item label="启用隐藏">
      <el-switch v-model="config.redactSecrets" />
      <el-text type="info" size="small" class="output-style-hint">
        识别常见凭据格式，仅隐藏对应的值。
      </el-text>
    </el-form-item>
    <el-form-item label="内置规则">
      <el-space wrap>
        <el-tag v-for="rule in builtinRules" :key="rule" size="small" effect="plain">
          {{ rule }}
        </el-tag>
      </el-space>
    </el-form-item>
    <el-form-item label="额外隐藏内容">
      <el-input
        v-model="extraHiddenText"
        type="textarea"
        :rows="4"
        placeholder="每行一项，按原文匹配；建议至少 3 个字符。"
        class="output-style-input" />
    </el-form-item>

    <h3>调试审计</h3>
    <el-form-item label="记录改写摘要">
      <el-switch v-model="config.debugAudit" />
      <el-text type="info" size="small" class="output-style-hint">
        记录最近 100 条发生改写的消息摘要，仅保存在内存。
      </el-text>
    </el-form-item>
  </el-form>

  <section class="output-style-section">
    <div class="output-style-section-header">
      <h3>改写预览</h3>
      <el-button type="primary" plain :loading="testing" @click="test">预览结果</el-button>
    </div>
    <el-input
      v-model="testText"
      type="textarea"
      :rows="3"
      maxlength="20000"
      show-word-limit
      placeholder="输入一段文本，查看当前配置的处理结果。" />
    <div v-if="testResult !== undefined" class="output-style-preview">
      <el-text tag="p" strong>处理结果</el-text>
      <el-input :model-value="testResult" type="textarea" :rows="3" readonly />
      <el-space wrap class="output-style-preview-hits">
        <el-text type="info" size="small">命中项：</el-text>
        <el-tag v-for="hit in testHits" :key="hit" size="small" effect="plain">
          {{ hitLabel(hit) }}
        </el-tag>
        <el-text v-if="testHits.length === 0" type="info" size="small">无</el-text>
      </el-space>
    </div>
  </section>

  <section class="output-style-section">
    <div class="output-style-section-header">
      <h3>审计记录</h3>
      <el-space>
        <el-button size="small" :icon="Refresh" :loading="auditLoading" @click="loadAudit">
          刷新
        </el-button>
        <el-button size="small" :disabled="audit.length === 0" @click="clearAudit">
          清空
        </el-button>
      </el-space>
    </div>
    <el-alert
      v-if="!config.debugAudit"
      type="info"
      :closable="false"
      title="调试审计未启用，当前不会记录新的改写摘要。" />
    <template v-else>
      <div v-if="isMobile" class="output-style-audit-list">
        <el-empty v-if="audit.length === 0" description="暂无记录" :image-size="60" />
        <div
          v-for="entry in audit"
          :key="`${entry.time}-${entry.target}`"
          class="output-style-audit-card">
          <div class="output-style-audit-head">
            <el-text size="small">{{ formatTime(entry.time) }}</el-text>
            <el-tag size="small" effect="plain">{{ entry.group ? '群聊' : '私聊' }}</el-tag>
          </div>
          <el-text class="output-style-audit-target" size="small">
            {{ entry.target }} · {{ entry.beforeLen }} → {{ entry.afterLen }}
          </el-text>
          <el-space wrap class="output-style-audit-hits">
            <el-tag v-for="hit in entry.hits" :key="hit" size="small" effect="plain">
              {{ hitLabel(hit) }}
            </el-tag>
          </el-space>
          <el-text class="output-style-audit-preview" size="small">
            {{ entry.preview || '-' }}
          </el-text>
        </div>
      </div>
      <el-table v-else :data="audit" size="small" max-height="360" empty-text="暂无记录">
        <el-table-column label="时间" width="170">
          <template #default="{ row }">{{ formatTime(row.time) }}</template>
        </el-table-column>
        <el-table-column label="目标" min-width="180">
          <template #default="{ row }">
            <el-tag size="small" effect="plain">{{ row.group ? '群聊' : '私聊' }}</el-tag>
            <span class="output-style-target">{{ row.target }}</span>
          </template>
        </el-table-column>
        <el-table-column label="命中项" min-width="160">
          <template #default="{ row }">
            <el-space wrap>
              <el-tag v-for="hit in row.hits" :key="hit" size="small" effect="plain">
                {{ hitLabel(hit) }}
              </el-tag>
            </el-space>
          </template>
        </el-table-column>
        <el-table-column label="长度" width="110">
          <template #default="{ row }">{{ row.beforeLen }} → {{ row.afterLen }}</template>
        </el-table-column>
        <el-table-column label="脱敏预览" min-width="240" show-overflow-tooltip>
          <template #default="{ row }">{{ row.preview || '-' }}</template>
        </el-table-column>
      </el-table>
    </template>
  </section>
</template>

<script setup lang="ts">
import { DocumentChecked, Refresh } from '@element-plus/icons-vue';
import { useWindowSize } from '@vueuse/core';
import dayjs from 'dayjs';
import { ElMessage } from 'element-plus';
import {
  clearOutputStyleAudit,
  getOutputStyle,
  getOutputStyleAudit,
  setOutputStyle,
  testOutputStyle,
  type OutputStyleAuditEntry,
  type OutputStyleConfig,
} from '~/api/outputStyle';

const builtinRules = [
  'token=',
  'access_token=',
  'api_key=',
  'password:',
  '密码：',
  '口令：',
  '解锁码：',
  'sk- 密钥',
  'Bearer 令牌',
];

const emptyConfig: OutputStyleConfig = {
  enable: false,
  stripEmoji: false,
  replySuffix: '',
  redactSecrets: false,
  extraHidden: [],
  debugAudit: false,
};

const { width: viewportWidth } = useWindowSize();
const isMobile = computed(() => viewportWidth.value <= 640);

const config = ref<OutputStyleConfig>({ ...emptyConfig });
const configLoaded = ref(false);
const extraHiddenText = ref('');
const loading = ref(true);
const saving = ref(false);
const audit = ref<OutputStyleAuditEntry[]>([]);
const auditLoading = ref(false);
const testText = ref('');
const testResult = ref<string | undefined>(undefined);
const testHits = ref<string[]>([]);
const testing = ref(false);

const hitLabels: Record<string, string> = {
  redact: '敏感信息隐藏',
  emoji: '表情符号',
  suffix: '统一后缀',
};

const hitLabel = (hit: string) => hitLabels[hit] || hit;
const formatTime = (ts: number) => dayjs.unix(ts).format('YYYY-MM-DD HH:mm:ss');

const applyConfig = (next: OutputStyleConfig) => {
  config.value = {
    ...emptyConfig,
    ...next,
    extraHidden: [...(next.extraHidden || [])],
  };
  extraHiddenText.value = config.value.extraHidden.join('\n');
};

const load = async () => {
  loading.value = true;
  configLoaded.value = false;
  try {
    const res = await getOutputStyle();
    if (res.result) {
      applyConfig(res.config);
      audit.value = res.audit || [];
      configLoaded.value = true;
    } else {
      ElMessage.error(res.err || '读取发言风格设置失败');
    }
  } catch (error) {
    console.error(error);
    ElMessage.error('读取发言风格设置失败');
  } finally {
    loading.value = false;
  }
};

const parseExtraHidden = () =>
  extraHiddenText.value
    .split('\n')
    .map(item => item.trim())
    .filter(item => item.length > 0);

const save = async () => {
  if (!configLoaded.value) {
    ElMessage.warning('配置尚未加载完成，请稍后再保存');
    return;
  }
  saving.value = true;
  try {
    const payload: OutputStyleConfig = {
      ...config.value,
      extraHidden: parseExtraHidden(),
    };
    const res = await setOutputStyle(payload);
    if (!res.result) {
      ElMessage.error(res.err || '保存发言风格设置失败');
      return;
    }
    applyConfig(payload);
    ElMessage.success('发言风格设置已保存');
    await loadAudit();
  } catch (error) {
    console.error(error);
    ElMessage.error('保存发言风格设置失败');
  } finally {
    saving.value = false;
  }
};

const loadAudit = async () => {
  auditLoading.value = true;
  try {
    const res = await getOutputStyleAudit();
    if (res.result) {
      audit.value = res.audit || [];
    } else {
      ElMessage.error(res.err || '读取审计记录失败');
    }
  } catch (error) {
    console.error(error);
    ElMessage.error('读取审计记录失败');
  } finally {
    auditLoading.value = false;
  }
};

const clearAudit = async () => {
  try {
    const res = await clearOutputStyleAudit();
    if (!res.result) {
      ElMessage.error(res.err || '清空审计记录失败');
      return;
    }
    audit.value = [];
    ElMessage.success('审计记录已清空');
  } catch (error) {
    console.error(error);
    ElMessage.error('清空审计记录失败');
  }
};

const test = async () => {
  testing.value = true;
  try {
    const res = await testOutputStyle(testText.value, {
      ...config.value,
      extraHidden: parseExtraHidden(),
    });
    if (!res.result) {
      ElMessage.error(res.err || '预览失败');
      return;
    }
    testResult.value = res.text;
    testHits.value = res.hits || [];
  } catch (error) {
    console.error(error);
    ElMessage.error('预览失败');
  } finally {
    testing.value = false;
  }
};

onMounted(load);
</script>

<style scoped>
.output-style-form {
  max-width: 60rem;
  margin-top: 1.5rem;
}

.output-style-form h3,
.output-style-section h3 {
  margin: 1.5rem 0 0.75rem;
}

.output-style-form h3:first-child {
  margin-top: 0;
}

.output-style-form :deep(.el-form-item__content) {
  flex-wrap: wrap;
  row-gap: 0.35rem;
}

.output-style-input {
  flex: 0 1 32rem;
  width: 100%;
  max-width: 32rem;
}

.output-style-hint {
  display: block;
  flex-basis: 100%;
  margin-top: 0;
  line-height: 1.5;
}

.output-style-section {
  max-width: 60rem;
  margin-top: 2rem;
}

.output-style-section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1rem;
}

.output-style-section-header h3 {
  margin: 0;
}

.output-style-preview {
  margin-top: 1rem;
  padding: 1rem;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--seal-panel-bg);
}

.output-style-preview-hits {
  margin-top: 0.75rem;
}

.output-style-target {
  margin-left: 0.5rem;
  word-break: break-all;
}

.output-style-audit-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.output-style-audit-card {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  padding: 0.85rem;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background: var(--seal-panel-bg);
}

.output-style-audit-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.output-style-audit-target,
.output-style-audit-preview {
  word-break: break-all;
}

.output-style-audit-preview {
  color: var(--el-text-color-regular);
}

@media (max-width: 640px) {
  .output-style-form :deep(.el-form-item) {
    display: block;
  }

  .output-style-form :deep(.el-form-item__label) {
    display: block;
    width: auto;
    margin-bottom: 0.35rem;
    text-align: left;
  }

  .output-style-section-header {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
