import { ScanSearch } from 'lucide-react';

export function Logo({ onClick }: { onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm shadow-indigo-600/30">
        <ScanSearch className="h-[18px] w-[18px]" strokeWidth={2.25} />
      </span>
      <span className="text-[15px] font-semibold tracking-tight text-slate-900">Crawl Finder</span>
    </button>
  );
}
