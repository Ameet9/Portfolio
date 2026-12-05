<script setup lang="ts">
import type { Widget } from '../lib/layout'

defineProps<{ widget: Widget; active: boolean }>()
const emit = defineEmits<{
  (e: 'begin', mode: 'move' | 'resize', ev: MouseEvent): void
  (e: 'key', ev: KeyboardEvent): void
}>()
</script>

<template>
  <section
    class="widget"
    :class="{ active }"
    :style="{ left: widget.x + 'px', top: widget.y + 'px', width: widget.width + 'px', height: widget.height + 'px' }"
  >
    <header
      class="bar"
      tabindex="0"
      role="button"
      :aria-label="`Widget ${widget.id}. Arrow keys move, Shift+arrow keys resize`"
      @mousedown.prevent="emit('begin', 'move', $event)"
      @keydown="emit('key', $event)"
    >
      Widget {{ widget.id }}
    </header>
    <div class="body"><slot>{{ widget.width }} × {{ widget.height }}</slot></div>
    <div class="handle" aria-hidden="true" @mousedown.prevent.stop="emit('begin', 'resize', $event)" />
  </section>
</template>

<style scoped>
.widget { position: absolute; background: #fff; border: 1px solid #cbd5e1; border-radius: 8px; box-sizing: border-box; display: flex; flex-direction: column; user-select: none; }
.widget.active { box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18); z-index: 1; }
.bar { padding: 6px 10px; background: #f1f5f9; border-radius: 8px 8px 0 0; cursor: grab; font: 600 13px system-ui; }
.bar:focus-visible { outline: 2px solid #2563eb; }
.body { padding: 8px 10px; font: 13px system-ui; color: #475569; flex: 1; overflow: hidden; }
.handle { position: absolute; right: 0; bottom: 0; width: 16px; height: 16px; cursor: nwse-resize; background: linear-gradient(135deg, transparent 50%, #94a3b8 50%); border-bottom-right-radius: 8px; }
</style>
