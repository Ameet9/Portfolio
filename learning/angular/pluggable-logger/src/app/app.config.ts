import { ApplicationConfig } from '@angular/core';
import { BufferedRemoteLoggerSink, ConsoleLoggerSink, provideLogging } from './logger';

export const appConfig: ApplicationConfig = {
  providers: [provideLogging(ConsoleLoggerSink, BufferedRemoteLoggerSink)],
};
