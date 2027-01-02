import { ChangeDetectionStrategy, Component } from '@angular/core'

@Component({
  selector: 'app-comments-widget',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ul class="comments">
    @for (c of comments; track c) {
      <li>{{ c }}</li>
    }
  </ul>`,
})
export class CommentsWidgetComponent {
  readonly comments = ['Looks great', 'Ship it', 'Needs a test']
}
