<template>
  <transition name="route-loading-fade">
    <div v-if="visible" class="route-loading-overlay" aria-busy="true">
      <div class="route-loading-bar" role="progressbar" aria-label="页面加载中">
        <div class="route-loading-bar__fill" :style="{ width: `${percent}%` }"></div>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';

const props = defineProps<{ active: boolean }>();

const visible = ref(false);
const percent = ref(0);

let hideTimer: number | undefined;
let stepTimers: number[] = [];
let startFrame: number | undefined;

const clearTimers = () => {
  stepTimers.forEach(id => window.clearTimeout(id));
  stepTimers = [];
  if (startFrame !== undefined) {
    window.cancelAnimationFrame(startFrame);
    startFrame = undefined;
  }
  if (hideTimer !== undefined) {
    window.clearTimeout(hideTimer);
    hideTimer = undefined;
  }
};

watch(
  () => props.active,
  active => {
    clearTimers();
    if (active) {
      visible.value = true;
      percent.value = 0;
      startFrame = window.requestAnimationFrame(() => {
        percent.value = 8;
      });
      stepTimers.push(window.setTimeout(() => (percent.value = 55), 280));
      stepTimers.push(window.setTimeout(() => (percent.value = 78), 800));
      stepTimers.push(window.setTimeout(() => (percent.value = 90), 1800));
      return;
    }
    if (!visible.value) {
      return;
    }
    percent.value = 100;
    hideTimer = window.setTimeout(() => {
      visible.value = false;
      percent.value = 0;
      hideTimer = undefined;
    }, 260);
  },
  { immediate: true },
);

onBeforeUnmount(clearTimers);
</script>

<style scoped>
.route-loading-overlay {
  position: absolute;
  inset: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--el-mask-color);
  cursor: progress;
}

.route-loading-bar {
  width: min(400px, 72%);
  height: 10px;
  border-radius: 999px;
  background: var(--seal-surface-muted);
  box-shadow: inset 0 0 0 1px var(--seal-border-color-light);
  overflow: hidden;
}

.route-loading-bar__fill {
  position: relative;
  height: 100%;
  border-radius: 999px;
  overflow: hidden;
  background: linear-gradient(90deg, var(--seal-progress-from) 0%, var(--seal-progress-to) 100%);
  box-shadow: 0 0 16px var(--seal-progress-glow);
  transition: width 0.25s cubic-bezier(0.22, 0.61, 0.36, 1);
}

@supports (background: linear-gradient(90deg, color-mix(in srgb, red 50%, white), red)) {
  .route-loading-bar__fill {
    background: linear-gradient(
      90deg,
      var(--seal-progress-from) 0%,
      var(--seal-progress-mid) 45%,
      var(--seal-progress-to) 100%
    );
  }
}

.route-loading-bar__fill::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    90deg,
    transparent 0%,
    var(--seal-progress-sheen) 45%,
    transparent 70%
  );
  transform: translateX(-100%);
  animation: route-loading-sheen 1.2s ease-in-out infinite;
}

.route-loading-fade-enter-active,
.route-loading-fade-leave-active {
  transition: opacity 0.18s ease;
}

.route-loading-fade-enter-from,
.route-loading-fade-leave-to {
  opacity: 0;
}

@keyframes route-loading-sheen {
  0% {
    transform: translateX(-100%);
  }
  55%,
  100% {
    transform: translateX(120%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .route-loading-bar__fill {
    transition: none;
  }
  .route-loading-bar__fill::after {
    animation: none;
  }
}
</style>
