import type { App } from 'vue'
import { vClickOutside } from './clickOutside'
import { vPermission } from './permission'
import { vTooltip } from './tooltip'

export { vClickOutside, vPermission, vTooltip }
export { can, setPermissions } from './permission'

export const DirectiveKit = {
  install(app: App): void {
    app.directive('click-outside', vClickOutside)
    app.directive('tooltip', vTooltip)
    app.directive('permission', vPermission)
  },
}
