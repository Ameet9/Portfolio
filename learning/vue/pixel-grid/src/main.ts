import { createApp, h, ref } from 'vue'
import GridView from './components/GridView.vue'

createApp({
  setup() {
    const rows = ref(500), cols = ref(100)
    return () => h('main', { style: 'font-family: system-ui; padding: 1rem' }, [
      h('h1', 'PixelGrid'),
      h('p', `${rows.value} × ${cols.value} = ${(rows.value * cols.value).toLocaleString()} cells, only the visible window is in the DOM`),
      h(GridView, { rows: rows.value, cols: cols.value }),
    ])
  },
}).mount('#app')
