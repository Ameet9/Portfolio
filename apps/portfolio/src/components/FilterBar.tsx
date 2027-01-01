interface FilterBarProps<T extends string> {
  label: string;
  search: string;
  onSearch: (value: string) => void;
  options: { value: T; count: number }[];
  active: T;
  onSelect: (value: T) => void;
}

/** Search box plus category buttons, shared by the Projects and Interview pages. */
export default function FilterBar<T extends string>({ label, search, onSearch, options, active, onSelect }: FilterBarProps<T>) {
  return (
    <div className="space-y-4">
      <input
        type="search"
        value={search}
        onChange={(e) => onSearch(e.target.value)}
        placeholder={label}
        aria-label={label}
        className="w-full max-w-md px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by category">
        {options.map(({ value, count }) => (
          <button
            key={value}
            type="button"
            onClick={() => onSelect(value)}
            aria-pressed={active === value}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              active === value
                ? 'bg-gray-900 dark:bg-white text-white dark:text-gray-900'
                : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
            }`}
          >
            {value} <span className="ml-1">({count})</span>
          </button>
        ))}
      </div>
    </div>
  );
}
