import { Link, useParams } from 'react-router-dom';
import { jsTopics, learningCategories, projectsByArea } from '../data/learningCategories';
import { fileUrl, sourceUrl } from '../lib/site';

export default function LearningCategory() {
  const { categoryId } = useParams<{ categoryId: string }>();

  const category = learningCategories.find((c) => c.id === categoryId);

  if (!category) {
    return (
      <div className="text-center py-20">
        <h1 className="text-2xl font-bold mb-4">Category not found</h1>
        <Link to="/learning" className="text-blue-600 hover:underline">Back to Learning</Link>
      </div>
    );
  }

  const isJavaScript = category.id === 'javascript';
  const projects = projectsByArea[category.id] ?? [];

  return (
    <div className="space-y-8 max-w-4xl">
    
      {/* Breadcrumb & Header */}
      <div>
        <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400 mb-4">
          <Link to="/learning" className="hover:text-gray-900 dark:hover:text-white transition-colors">Learning</Link>
          <span>/</span>
          <span className="text-gray-900 dark:text-white font-medium">{category.name}</span>
        </div>
      
        <h1 className="text-3xl font-bold mb-2 flex items-center gap-3">
          <span className="text-4xl" aria-hidden="true">{category.icon}</span> {category.name}
        </h1>
        <p className="text-gray-600 dark:text-gray-400">
          {isJavaScript
            ? 'Technical notes covering mechanics, patterns and optimization.'
            : `Practice projects in ${category.name}, each with a README and working code.`}
        </p>
      </div>

      {isJavaScript ? (
        <>
          {/* Topics Grid */}
          <div className="grid gap-4 sm:grid-cols-2">
            {jsTopics.map((topic) => (
              <div 
                key={topic.id}
                className="p-5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950 flex flex-col h-full min-w-0"
              >
                <div className="flex items-start justify-between gap-4 mb-2">
                  <h2 className="font-semibold text-lg leading-snug">{topic.title}</h2>
                  <span className="text-xs font-mono font-medium text-gray-600 dark:text-gray-400 bg-gray-100 dark:bg-gray-900 px-2 py-1 rounded">
                    #{topic.id}
                  </span>
                </div>
              
                <div className="mt-auto pt-4 flex justify-between items-end">
                  <code className="text-[11px] text-gray-500 dark:text-gray-400 font-mono truncate min-w-0 mr-4">
                    learning/javascript/{topic.path}.md
                  </code>
                  <a 
                    href={fileUrl(`learning/javascript/${topic.path}.md`)}
                    aria-label={`Read note: ${topic.title}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Read note →
                  </a>
                </div>
              </div>
            ))}
          </div>
        
          {/* Exercise Link */}
          <div className="mt-8 p-6 rounded-xl bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-800 text-center">
            <h2 className="font-semibold mb-2">Ready to test this knowledge?</h2>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
              The curriculum includes a set of senior-level practical exercises covering these mechanics.
            </p>
            <a
              href={fileUrl('learning/javascript/exercises.md')}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              Open the exercises →
            </a>
          </div>
        </>
      ) : projects.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {projects.map((p) => (
            <div
              key={p.id}
              className="p-5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950 flex flex-col h-full min-w-0"
            >
              <h2 className="font-semibold text-lg leading-snug mb-2">{p.title}</h2>
              {p.desc && <p className="text-sm text-gray-600 dark:text-gray-400">{p.desc}</p>}
              <div className="mt-auto pt-4 flex justify-between items-end gap-4">
                <code className="text-[11px] text-gray-500 dark:text-gray-400 font-mono truncate min-w-0">
                  learning/{category.id}/{p.id}
                </code>
                <a
                  href={sourceUrl(`learning/${category.id}/${p.id}`)}
                  aria-label={`View code: ${p.title}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  View code →
                </a>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="p-12 mt-8 rounded-xl border border-dashed border-gray-300 dark:border-gray-700 text-center bg-gray-50 dark:bg-gray-900/20">
          <div className="text-4xl mb-4 opacity-50">{category.icon}</div>
          <h2 className="text-xl font-semibold mb-2">Nothing here yet</h2>
          <p className="text-gray-500 dark:text-gray-400 max-w-md mx-auto">
            There are no {category.name} notes or projects yet.
          </p>
        </div>
      )}

    </div>
  );
}
