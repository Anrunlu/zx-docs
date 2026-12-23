<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { withBase } from "vuepress/client";

const props = defineProps<{ src: string; name: string; description: string }>();
const demoUrl = computed(() => withBase(props.src));
const frame = ref<HTMLIFrameElement>();
const height = ref(1200);
let observer: ResizeObserver | undefined;

function viewportCap(): number {
  return Math.max(420, window.innerHeight - 48);
}

function fitDemo(): void {
  observer?.disconnect();
  const body = frame.value?.contentDocument?.body;
  if (!body?.firstElementChild) return;

  // 独立页面以视口为最小高度；嵌入时按内容计算，缩短输入后也能收回空白。
  // 内容高于窗口时，把演示限制在当前视口内滚动，底部悬浮按钮才能一直留在可见区域。
  body.style.minHeight = "0";
  const measure = () => {
    height.value = Math.min(Math.ceil(body.getBoundingClientRect().height), viewportCap());
  };
  measure();
  if (typeof ResizeObserver !== "undefined") {
    observer = new ResizeObserver(measure);
    observer.observe(body);
  }
}

onMounted(() => {
  fitDemo();
  window.addEventListener("resize", fitDemo);
});
onBeforeUnmount(() => {
  observer?.disconnect();
  window.removeEventListener("resize", fitDemo);
});
</script>

<template>
  <p><a :href="demoUrl" target="_blank" rel="noopener">在新窗口打开{{ name }}演示</a></p>
  <iframe
    ref="frame"
    :src="demoUrl"
    :height="height"
    :title="`${name}交互演示：${description}`"
    loading="lazy"
    @load="fitDemo"
  ></iframe>
</template>

<style scoped>
iframe {
  display: block;
  width: 100%;
  margin: 1rem 0;
  border: 0;
  max-height: calc(100vh - 48px);
}
</style>
