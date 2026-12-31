<script setup lang="ts">
import { computed } from 'vue'
import { cellValue, computeGridWindow } from '../lib/viewport'
import { useScrollFrame } from '../lib/useScrollFrame'

const props = withDefaults(defineProps<{
  rows: number; cols: number; rowHeight?: number; colWidth?: number; width?: number; height?: number; overscan?: number
  headerHeight?: number; headerWidth?: number
}>(), { rowHeight: 28, colWidth: 90, width: 600, height: 400, overscan: 2, headerHeight: 28, headerWidth: 60 })

const { top, left, onScroll } = useScrollFrame()

const bodyW = computed(() => props.width - props.headerWidth)
const bodyH = computed(() => props.height - props.headerHeight)
const win = computed(() => computeGridWindow({
  scrollTop: top.value, scrollLeft: left.value, viewportWidth: bodyW.value, viewportHeight: bodyH.value,
  rowHeight: props.rowHeight, colWidth: props.colWidth, rows: props.rows, cols: props.cols, overscan: props.overscan,
}))
const rowIdx = computed(() => Array.from({ length: win.value.rowEnd - win.value.rowStart }, (_, i) => win.value.rowStart + i))
const colIdx = computed(() => Array.from({ length: win.value.colEnd - win.value.colStart }, (_, i) => win.value.colStart + i))
const colLabel = (c: number) => { let s = ''; let n = c; do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1 } while (n >= 0); return s }
</script>

<template>
  <div class="grid" :style="{ width: width + 'px', height: height + 'px' }" role="grid" :aria-rowcount="rows" :aria-colcount="cols">
    <!-- sticky column headers: rendered OUTSIDE the scrolled box, shifted by scrollLeft so they stay in step -->
    <div class="corner" :style="{ width: headerWidth + 'px', height: headerHeight + 'px' }" />
    <div class="colheads" :style="{ left: headerWidth + 'px', width: bodyW + 'px', height: headerHeight + 'px' }">
      <div v-for="c in colIdx" :key="c" class="head" data-colhead role="columnheader" :aria-colindex="c + 1"
           :style="{ width: colWidth + 'px', height: headerHeight + 'px', transform: `translateX(${c * colWidth - win.scrollLeft}px)` }">{{ colLabel(c) }}</div>
    </div>
    <div class="rowheads" :style="{ top: headerHeight + 'px', width: headerWidth + 'px', height: bodyH + 'px' }">
      <div v-for="r in rowIdx" :key="r" class="head" data-rowhead role="rowheader" :aria-rowindex="r + 1"
           :style="{ width: headerWidth + 'px', height: rowHeight + 'px', transform: `translateY(${r * rowHeight - win.scrollTop}px)` }">{{ r + 1 }}</div>
    </div>
    <div class="body" data-testid="body" :style="{ left: headerWidth + 'px', top: headerHeight + 'px', width: bodyW + 'px', height: bodyH + 'px' }" @scroll.passive="onScroll">
      <div class="spacer" :style="{ width: win.totalWidth + 'px', height: win.totalHeight + 'px' }">
        <template v-for="r in rowIdx" :key="r">
          <div v-for="c in colIdx" :key="c" class="cell" data-cell role="gridcell" :aria-rowindex="r + 1" :aria-colindex="c + 1"
               :style="{ width: colWidth + 'px', height: rowHeight + 'px', transform: `translate(${c * colWidth}px, ${r * rowHeight}px)` }">{{ cellValue(r, c) }}</div>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.grid { position: relative; overflow: hidden; border: 1px solid #999; font: 12px system-ui }
.body { position: absolute; overflow: auto }
.spacer { position: relative }
.cell, .head { position: absolute; top: 0; left: 0; box-sizing: border-box; border: 1px solid #ddd; padding: 4px; white-space: nowrap; overflow: hidden; background: #fff; will-change: transform }
.head { background: #f1f1f1; font-weight: 600 }
.colheads, .rowheads { position: absolute; overflow: hidden }
.colheads { top: 0 } .rowheads { left: 0 }
.corner { position: absolute; top: 0; left: 0; background: #e5e5e5 }
</style>
