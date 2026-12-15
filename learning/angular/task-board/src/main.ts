import { bootstrapApplication } from '@angular/platform-browser';
import { TaskBoardComponent } from './app/task-board.component';

bootstrapApplication(TaskBoardComponent).catch((err) => console.error(err));
