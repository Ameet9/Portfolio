import { Globe2, ListChecks, Radar, ShieldCheck } from 'lucide-react';
import { CrawlView } from './components/CrawlView';
import { Logo } from './components/Logo';
import { SearchForm } from './components/SearchForm';
import { Button } from './components/ui';
import { useCrawl } from './useCrawl';

const STEPS = [
  { icon: Globe2, title: 'Start at the homepage', text: 'Enter any public website. Only pages on that same domain are visited; external links are never followed.' },
  { icon: Radar, title: 'Explore every internal page', text: 'Links are followed level by level (breadth-first), including links added by JavaScript, while respecting robots.txt.' },
  { icon: ListChecks, title: 'Collect every match', text: 'Each page is searched for your tag, selector, text or metadata, with the exact page URL for every result.' },
];

export default function App() {
  const { state, start, stop, reset } = useCrawl();
  const home = state.phase === 'idle' || state.phase === 'starting';

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <div className="bg-grid pointer-events-none absolute inset-x-0 top-0 h-[520px]" aria-hidden />
      <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
        <Logo onClick={reset} />
        {!home && (
          <Button variant="secondary" size="sm" onClick={reset}>
            New search
          </Button>
        )}
      </header>

      <main className="relative z-10 mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        {home ? (
          <div className="mx-auto max-w-3xl pt-8 sm:pt-16">
            <div className="text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-100 bg-white/80 px-3 py-1 text-xs font-medium text-indigo-700 shadow-xs">
                <ShieldCheck className="h-3.5 w-3.5" /> Same-domain only · respects robots.txt
              </span>
              <h1 className="mt-5 text-4xl font-semibold tracking-tight text-balance text-slate-900 sm:text-5xl">Find Anything Inside a Website.</h1>
              <p className="mx-auto mt-4 max-w-xl text-lg text-pretty text-slate-500">Crawl internal pages and extract exactly what you're looking for.</p>
            </div>
            <div className="mt-10">
              <SearchForm onStart={start} busy={state.phase === 'starting'} error={state.error} />
            </div>
            <section className="mt-12 grid gap-4 sm:grid-cols-3" aria-label="How it works">
              {STEPS.map((s, i) => (
                <div key={s.title} className="rounded-2xl border border-slate-200/70 bg-white/60 p-5">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
                      <s.icon className="h-4 w-4" />
                    </span>
                    <span className="text-xs font-medium text-slate-400">Step {i + 1}</span>
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-slate-900">{s.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-500">{s.text}</p>
                </div>
              ))}
            </section>
          </div>
        ) : (
          <div className="pt-2">
            {state.error && <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{state.error}</div>}
            <CrawlView state={state} onStop={stop} />
          </div>
        )}
      </main>
      <footer className="relative z-10 pb-8 text-center text-xs text-slate-400">Crawl Finder crawls politely: it never submits forms, logs in, or bypasses access restrictions.</footer>
    </div>
  );
}
