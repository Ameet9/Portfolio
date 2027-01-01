import { Suspense, lazy } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import Layout from './components/Layout';
import ErrorBoundary from './components/ErrorBoundary';
import LoadingSpinner from './components/LoadingSpinner';
import RouteEffects from './components/RouteEffects';

// Lazy-loaded route components for code splitting
const Home = lazy(() => import('./pages/Home'));
const Projects = lazy(() => import('./pages/Projects'));
const Crawl = lazy(() => import('./pages/Crawl'));
const Learning = lazy(() => import('./pages/Learning'));
const LearningCategory = lazy(() => import('./pages/LearningCategory'));
const Interview = lazy(() => import('./pages/Interview'));
const SystemDesign = lazy(() => import('./pages/SystemDesign'));
const XuBook = lazy(() => import('./pages/book/XuBook'));
const DdiaBook = lazy(() => import('./pages/book/DdiaBook'));
const About = lazy(() => import('./pages/About'));
const Resume = lazy(() => import('./pages/Resume'));
const NotFound = lazy(() => import('./pages/NotFound'));

function App() {
  const { pathname } = useLocation();

  return (
    <Layout>
      <RouteEffects />
      {/* Keyed by path, so navigating away from a page that crashed recovers. */}
      <ErrorBoundary key={pathname}>
        <Suspense fallback={<LoadingSpinner />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="/crawl" element={<Crawl />} />
            <Route path="/learning" element={<Learning />} />
            <Route path="/learning/:categoryId" element={<LearningCategory />} />
            <Route path="/interview" element={<Interview />} />
            <Route path="/system-design/book/*" element={<XuBook />} />
            <Route path="/system-design/ddia/*" element={<DdiaBook />} />
            <Route path="/system-design" element={<SystemDesign />} />
            <Route path="/resume" element={<Resume />} />
            <Route path="/about" element={<About />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </Layout>
  );
}

export default App;
