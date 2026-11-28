import { ref } from 'vue';

/**
 * 路由级加载状态。
 *
 * 由 main.ts 的路由守卫写入，主容器用它显示全页遮罩。
 * 不再写入 localStorage，避免上次中断加载后下次启动残留 true。
 */
export const routeLoading = ref(false);
