import { Link } from 'react-router-dom';
import { categoryCount, learningCategories } from '../data/learningCategories';

const written = learningCategories.filter((c) => categoryCount(c.id));
const planned = learningCategories.filter((c) => !categoryCount(c.id));

export default function Learning() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold mb-2">Engineering Notebook</h1>
        <p className="text-gray-600 dark:text-gray-400">
          Practice projects and technical notes, grouped by technology. Every entry links to its source on GitHub.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {written.map((category) => (
          <Link
            key={category.id}
            to={`/learning/${category.id}`}
            className="group p-5 rounded-xl border border-gray-200 dark:border-gray-800 hover:border-gray-400 dark:hover:border-gray-600 transition-colors"
          >
            <div className="text-2xl mb-3" aria-hidden="true">{category.icon}</div>
            <h2 className="font-semibold mb-1 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
              {category.name}
            </h2>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {categoryCount(category.id)}
            </p>
          </Link>
        ))}
      </div>

      <p className="text-sm text-gray-600 dark:text-gray-400">
        <span className="font-medium">Planned next:</span> {planned.map((c) => c.name).join(', ')}.
      </p>
    </div>
  );
}
