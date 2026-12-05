// ─── Flagship Projects ────────────────────────────────────────────────────────
const flagshipProjects = [
  {
    id: 'enterprise-saas',
    title: 'Enterprise SaaS Platform',
    level: 'Intermediate → Advanced',
    maturity: 1,
    stack: ['React', 'TypeScript', 'FastAPI', 'PostgreSQL', 'Redis'],
    description: 'Full-stack fundamentals with authentication, RBAC, dashboard, CRUD, background jobs, and CI/CD.',
  },
  {
    id: 'realtime-platform',
    title: 'Real-Time Collaboration Platform',
    level: 'Advanced',
    maturity: 1,
    stack: ['React', 'TypeScript', 'FastAPI', 'WebSockets', 'Redis'],
    description: 'WebSocket-based real-time architecture with presence, rooms, messaging, and concurrency handling.',
  },
  {
    id: 'marketplace',
    title: 'E-Commerce / Marketplace',
    level: 'Advanced',
    maturity: 1,
    stack: ['React', 'TypeScript', 'Python', 'PostgreSQL', 'Redis', 'GCP'],
    description: 'Transactions, idempotency, eventual consistency, and distributed workflows.',
  },
  {
    id: 'job-processing',
    title: 'Distributed Job Processing',
    level: 'Advanced',
    maturity: 1,
    stack: ['Python', 'Redis', 'PostgreSQL'],
    description: 'Queue-based job system with workers, retries, dead-letter queues, and monitoring.',
  },
  {
    id: 'analytics-platform',
    title: 'Analytics Platform',
    level: 'Advanced',
    maturity: 1,
    stack: ['React', 'TypeScript', 'Python', 'PostgreSQL', 'MongoDB'],
    description: 'Event collection, dashboards, aggregation, and OLTP vs analytics data modeling.',
  },
  {
    id: 'ai-knowledge-platform',
    title: 'AI Engineering Knowledge Platform',
    level: 'Advanced',
    maturity: 1,
    stack: ['React', 'TypeScript', 'FastAPI', 'PostgreSQL', 'pgvector'],
    description: 'RAG pipeline with document ingestion, citations, evaluation, and cost tracking.',
  },
  {
    id: 'ai-engineering-agent',
    title: 'AI Software Engineering Agent',
    level: 'Advanced',
    maturity: 1,
    stack: ['Python', 'FastAPI', 'LLM', 'MCP'],
    description: 'Agent with tool calling, planning, memory, human-in-the-loop, and observability.',
  },
  {
    id: 'multi-tenant-saas',
    title: 'Multi-Tenant SaaS',
    level: 'Expert',
    maturity: 1,
    stack: ['React', 'TypeScript', 'FastAPI', 'PostgreSQL'],
    description: 'Tenant isolation, feature flags, API keys, usage limits, and billing abstraction.',
  },
  {
    id: 'cloud-native-platform',
    title: 'Cloud-Native Production System',
    level: 'Expert',
    maturity: 1,
    stack: ['Docker', 'Cloud Run', 'Terraform', 'PostgreSQL', 'Redis'],
    description: 'Complete production deployment with CI/CD, IaC, observability, and autoscaling.',
  },
  {
    id: 'system-design-playground',
    title: 'System Design Playground',
    level: 'Senior → Expert',
    maturity: 1,
    stack: ['Architecture', 'System Design'],
    description: 'Interactive system design case studies with architecture diagrams and trade-off analysis.',
  },
];

// ─── Daily Builds ─────────────────────────────────────────────────────────────
type Category = 'System Design' | 'React' | 'Vue' | 'Angular' | 'Python' | 'DSA';

interface DailyProject {
  id: string;
  title: string;
  date: string;
  category: Category;
  stack: string[];
  description: string;
  concepts: string[];
  path: string;
}

const dailyProjects: DailyProject[] = [
  // Sept 9
  {
    id: 'token-bucket-rate-limiter',
    title: 'Token Bucket Rate Limiter',
    date: 'Sept 9',
    category: 'System Design',
    stack: ['Python', 'Flask', 'Redis', 'Docker'],
    description: 'Rate limiting microservice using the token bucket algorithm, backed by Redis for distributed state. Includes atomic Lua script variant to eliminate race conditions.',
    concepts: ['Token bucket algorithm', 'Redis shared state', 'Atomic Lua scripts', 'Docker Compose'],
    path: 'learning/system-design/rate-limiter',
  },
  {
    id: 'react-hooks-library',
    title: 'useDebounce + useInfiniteScroll Hooks',
    date: 'Sept 9',
    category: 'React',
    stack: ['React', 'TypeScript', 'Vite'],
    description: 'Custom hook mini-library: debounced GitHub repo search and infinite scroll via IntersectionObserver. No external libraries — hand-rolled to understand the internals.',
    concepts: ['Custom hooks', 'IntersectionObserver', 'AbortController', 'Debouncing'],
    path: 'learning/react/hooks-demo',
  },
  {
    id: 'lru-cache',
    title: 'LRU Cache from Scratch',
    date: 'Sept 9',
    category: 'DSA',
    stack: ['Python'],
    description: 'O(1) get/put LRU Cache using HashMap + Doubly Linked List with sentinel nodes. Includes OrderedDict comparison and 17 passing tests.',
    concepts: ['HashMap + DLL', 'Sentinel nodes', 'O(1) eviction', 'Cache patterns'],
    path: 'learning/dsa/lru-cache',
  },
  // Sept 10
  {
    id: 'nginx-load-balancer',
    title: 'Nginx Load Balancer ("Two Behind One")',
    date: 'Sept 10',
    category: 'System Design',
    stack: ['Python', 'Flask', 'Nginx', 'Docker'],
    description: 'Two identical Flask instances behind an Nginx reverse proxy with round-robin load balancing and health checks. Demonstrates horizontal scaling.',
    concepts: ['Round-robin LB', 'Health checks', 'Statelessness', 'Docker Compose'],
    path: 'learning/system-design/load-balancer',
  },
  {
    id: 'react-infinite-scroll',
    title: 'Infinite Scroll (JSONPlaceholder)',
    date: 'Sept 10',
    category: 'React',
    stack: ['React', 'TypeScript', 'Vite'],
    description: 'Standalone useInfiniteScroll hook fetching paginated posts. IntersectionObserver sentinel pattern with loading and end-of-list states.',
    concepts: ['IntersectionObserver', 'Pagination', 'Loading states', 'Custom hooks'],
    path: 'learning/react/infinite-scroll',
  },
  {
    id: 'trie-autocomplete',
    title: 'Autocomplete Engine with Trie',
    date: 'Sept 10',
    category: 'DSA',
    stack: ['Python'],
    description: 'Prefix tree (Trie) with insert, search, starts_with, autocomplete sorted by frequency, and delete with bottom-up node cleanup. Interactive CLI included.',
    concepts: ['Trie / Prefix Tree', 'O(L) lookup', 'DFS traversal', 'Frequency ranking'],
    path: 'learning/dsa/trie',
  },
  // Sept 11
  {
    id: 'redis-rate-limiter',
    title: 'Redis-Backed Rate Limiter',
    date: 'Sept 11',
    category: 'System Design',
    stack: ['Python', 'Flask', 'Redis', 'Docker'],
    description: 'Atomic Lua script token bucket backed by Redis. 429 responses with Retry-After and X-RateLimit-Remaining headers.',
    concepts: ['Token bucket', 'Lua atomicity', 'Distributed rate limiting', 'HTTP 429'],
    path: 'learning/system-design/redis-rate-limiter',
  },
  {
    id: 'angular-live-search',
    title: 'Angular Live Search (RxJS)',
    date: 'Sept 11',
    category: 'Angular',
    stack: ['Angular 18', 'TypeScript', 'RxJS'],
    description: 'Standalone Angular app searching GitHub users with debounceTime, distinctUntilChanged, and switchMap. Cancels in-flight requests on new input.',
    concepts: ['switchMap vs mergeMap', 'debounceTime', 'Standalone components', 'RxJS operators'],
    path: 'learning/angular/live-search',
  },
  {
    id: 'min-heap-meeting-rooms',
    title: 'Min-Heap + Meeting Rooms II',
    date: 'Sept 11',
    category: 'DSA',
    stack: ['Python'],
    description: 'From-scratch MinHeap with bubble up/down. Solves Meeting Rooms II: minimum rooms needed for overlapping intervals using greedy + heap approach.',
    concepts: ['Binary heap', 'Bubble up/down', 'Interval scheduling', 'Greedy algorithms'],
    path: 'learning/dsa/heap',
  },
  // Sept 12
  {
    id: 'serverless-notes',
    title: 'Serverless Notes API (LocalStack)',
    date: 'Sept 12',
    category: 'System Design',
    stack: ['Python', 'AWS Lambda', 'API Gateway', 'LocalStack'],
    description: 'Notes REST API (CRUD) on Lambda + API Gateway using LocalStack to fake AWS locally. Demonstrates stateless compute, cold starts, and Lambda handler contract.',
    concepts: ['Serverless', 'Lambda handler', 'Cold starts', 'LocalStack'],
    path: 'learning/system-design/serverless-notes',
  },
  {
    id: 'websocket-chat',
    title: 'Real-Time WebSocket Chat',
    date: 'Sept 12',
    category: 'Python',
    stack: ['Python', 'FastAPI', 'WebSockets'],
    description: 'Multi-user chat room with ConnectionManager broadcasting messages to all clients. Handles disconnects cleanly with a Vanilla JS frontend.',
    concepts: ['WebSocket protocol', 'Broadcast pattern', 'Async Python', 'Connection lifecycle'],
    path: 'learning/python/websocket-chat',
  },
  {
    id: 'topological-sort',
    title: 'Build-Order Resolver (Topo Sort)',
    date: 'Sept 12',
    category: 'DSA',
    stack: ['Python'],
    description: "Kahn's BFS and DFS topological sort with CycleDetectedError. CLI demo resolves a software build pipeline and detects circular dependencies.",
    concepts: ["Kahn's algorithm", 'DAG', 'Cycle detection', 'Dependency ordering'],
    path: 'learning/dsa/topological-sort',
  },
  // Sept 13
  {
    id: 'rabbitmq-order-pipeline',
    title: 'RabbitMQ Order Pipeline',
    date: 'Sept 13',
    category: 'System Design',
    stack: ['Python', 'FastAPI', 'RabbitMQ', 'Docker'],
    description: 'Producer API accepts orders (202 Accepted) and queues them. Consumer worker processes asynchronously with ~20% simulated failures routed to a dead-letter queue.',
    concepts: ['Producer-consumer', 'Dead-letter queue', 'Manual ack', 'Async processing'],
    path: 'learning/system-design/order-pipeline',
  },
  {
    id: 'vue-kanban',
    title: 'Drag-and-Drop Kanban Board',
    date: 'Sept 13',
    category: 'Vue',
    stack: ['Vue 3', 'Pinia', 'Vite'],
    description: 'Trello-style board with normalized Pinia state (cards by ID, columns hold IDs). Native HTML5 drag-and-drop, undo history, and localStorage persistence.',
    concepts: ['Pinia', 'State normalization', 'Optimistic UI', 'HTML5 drag-and-drop'],
    path: 'learning/vue/kanban',
  },
  {
    id: 'union-find',
    title: 'Union-Find (Disjoint Set Union)',
    date: 'Sept 13',
    category: 'DSA',
    stack: ['Python'],
    description: 'Path compression + union by rank giving near-O(1) amortized ops. Solves Friend Circles and a NetworkMonitor for incremental connectivity queries.',
    concepts: ['Path compression', 'Union by rank', 'O(α(n))', 'Online algorithms'],
    path: 'learning/dsa/union-find',
  },
  // Sept 14
  {
    id: 'k8s-self-healing',
    title: 'Self-Healing Pods with Kubernetes',
    date: 'Sept 14',
    category: 'System Design',
    stack: ['Kubernetes', 'Minikube', 'Docker', 'Python'],
    description: 'Local K8s cluster demonstrating the orchestration control loop. Features a Flask API managed by a Deployment with replicas and liveness/readiness probes, automatically recovering from manual pod deletion.',
    concepts: ['Reconciliation loop', 'Deployments vs Pods', 'Services', 'Liveness/Readiness probes'],
    path: 'learning/system-design/k8s-self-healing',
  },
  {
    id: 'websocket-ticker',
    title: 'Live Ticker (Auto-Reconnecting WebSocket)',
    date: 'Sept 14',
    category: 'React',
    stack: ['React', 'TypeScript', 'WebSockets'],
    description: 'Custom React hook for WebSockets implementing exponential backoff and connection state management. Visualizes live price ticks with flash-green/red CSS animations using refs.',
    concepts: ['WebSockets', 'Exponential backoff', 'useEffect cleanup', 'useRef for previous state'],
    path: 'learning/react/websocket-ticker',
  },
  {
    id: 'lcs-diff',
    title: 'Text Diff Tool (Longest Common Subsequence)',
    date: 'Sept 14',
    category: 'DSA',
    stack: ['Python'],
    description: 'A line-by-line file comparison tool built from scratch using the DP Longest Common Subsequence algorithm. Demonstrates building the DP table and backtracking to generate +/- diffs.',
    concepts: ['Dynamic Programming', 'LCS', 'Backtracking DP table', 'Git diff concepts'],
    path: 'learning/dsa/lcs-diff',
  },
  // Sept 15
  {
    id: 'terraform-localstack',
    title: 'Terraform-in-a-Box (S3 Static Site)',
    date: 'Sept 15',
    category: 'System Design',
    stack: ['Terraform', 'LocalStack', 'AWS', 'Docker'],
    description: 'Infrastructure as Code deployment of a public S3 static website using LocalStack. Demonstrates state file mechanics, configuration drift, and the init/plan/apply/destroy lifecycle locally without cloud costs.',
    concepts: ['Infrastructure as Code (IaC)', 'Terraform state', 'Idempotency', 'LocalStack fake AWS'],
    path: 'learning/system-design/terraform-localstack',
  },
  {
    id: 'angular-signals-cart',
    title: 'Signals-Powered Shopping Cart',
    date: 'Sept 15',
    category: 'Angular',
    stack: ['Angular 18', 'TypeScript'],
    description: 'A reactive shopping cart built entirely with Angular Signals (no RxJS). Demonstrates signal() for mutable state, computed() for derived totals/discounts, and effect() for syncing to localStorage.',
    concepts: ['Angular Signals', 'computed vs effect', 'Standalone components', 'Fine-grained reactivity'],
    path: 'learning/angular/signals-cart',
  },
  {
    id: 'monotonic-deque',
    title: 'Real-Time Price Tracker (Monotonic Deque)',
    date: 'Sept 15',
    category: 'DSA',
    stack: ['Python'],
    description: 'Streaming metric tracker that calculates sliding window maximums in amortized O(1) time per tick using a monotonic deque, avoiding the O(n*k) naive rescan.',
    concepts: ['Monotonic deque', 'Sliding window max', 'Amortized O(1)', 'Streaming algorithms'],
    path: 'learning/dsa/sliding-window-max',
  },
  // Sept 16
  {
    id: 'circuit-breaker',
    title: 'Circuit Breaker Pattern',
    date: 'Sept 16',
    category: 'System Design',
    stack: ['Python', 'Flask'],
    description: 'Full circuit breaker state machine (CLOSED → OPEN → HALF_OPEN → CLOSED) protecting against a flaky downstream service. Includes timeout handling and fail-fast behavior.',
    concepts: ['Circuit breaker states', 'Cascading failure prevention', 'Fail-fast pattern', 'Timeout handling'],
    path: 'learning/system-design/circuit-breaker',
  },
  {
    id: 'jwt-expense-tracker',
    title: 'JWT-Authenticated Expense Tracker',
    date: 'Sept 16',
    category: 'Python',
    stack: ['Python', 'FastAPI', 'SQLAlchemy', 'JWT'],
    description: 'Auth-protected CRUD API with signup/login, bcrypt password hashing, JWT tokens, and per-user expense scoping to prevent IDOR vulnerabilities.',
    concepts: ['JWT stateless auth', 'bcrypt hashing', 'IDOR prevention', 'FastAPI Depends'],
    path: 'learning/python/expense-tracker',
  },
  {
    id: 'number-of-islands',
    title: 'Number of Islands (Grid BFS/DFS)',
    date: 'Sept 16',
    category: 'DSA',
    stack: ['Python'],
    description: 'Classic grid traversal problem solved with both DFS (recursive sink) and BFS (deque). Includes a no-modify variant using a visited set and the flood-fill pattern family.',
    concepts: ['DFS vs BFS', 'Grid traversal', 'Flood fill pattern', 'Visited-state tracking'],
    path: 'learning/dsa/grid-traversal',
  },
  // Sept 17
  // Sept 17
  {
    id: 'vue-command-palette',
    title: 'Command Palette (Cmd+K)',
    date: 'Sept 17',
    category: 'Vue',
    stack: ['Vue 3', 'Vite'],
    description: 'Spotlight/Notion-style Cmd+K command palette with fuzzy subsequence search, keyboard navigation, Teleport rendering, focus management, and ARIA accessibility.',
    concepts: ['Composables', 'Teleport', 'Fuzzy matching', 'Focus management'],
    path: 'learning/vue/command-palette',
  },
  {
    id: 'dijkstra-flights',
    title: 'Flight Route Optimizer (Dijkstra)',
    date: 'Sept 17',
    category: 'DSA',
    stack: ['Python'],
    description: 'Dijkstra\'s shortest-path algorithm with heapq min-heap on a realistic 8-city flight network. Includes path reconstruction and the "Cheapest Flights Within K Stops" LeetCode variant.',
    concepts: ['Dijkstra\'s algorithm', 'Min-heap / heapq', 'Path reconstruction', 'K-stops variant'],
    path: 'learning/dsa/dijkstra',
  },
  // Sept 18
  {
    id: 'consistent-hashing',
    title: 'Consistent Hashing Simulator (FastAPI)',
    date: 'Sept 18',
    category: 'System Design',
    stack: ['Python', 'FastAPI'],
    description: 'Working consistent hashing ring with virtual nodes (replicas) exposed via a REST API to demonstrate scale out/in without massive cache stampedes.',
    concepts: ['Consistent hashing', 'Virtual nodes', 'bisect', 'Cache stampede prevention'],
    path: 'learning/system-design/consistent-hashing',
  },
  {
    id: 'vue-virtual-scroll',
    title: 'Virtual Scroll List (10,000+ Items)',
    date: 'Sept 18',
    category: 'Vue',
    stack: ['Vue 3', 'Vite'],
    description: 'High-performance virtualized list rendering 10,000 items without lag by maintaining a fixed DOM node count (~20) and tracking scroll offsets.',
    concepts: ['DOM virtualization', 'computed efficiency', 'Scroll interception', 'Performance profiling'],
    path: 'learning/vue/virtual-scroll',
  },
  {
    id: 'lfu-cache',
    title: 'LFU (Least Frequently Used) Cache',
    date: 'Sept 18',
    category: 'DSA',
    stack: ['Python'],
    description: 'Amortized O(1) LFU cache built using three parallel hash maps and OrderedDict to achieve eviction of the least frequently (and then least recently) used keys.',
    concepts: ['O(1) lookups', 'OrderedDict tie-breaks', 'Multi-map architecture', 'Frequency bumping'],
    path: 'learning/dsa/lfu-cache',
  },
  // Sept 19
  {
    id: 'distributed-locking',
    title: 'LockStep (Distributed Locking)',
    date: 'Sept 19',
    category: 'System Design',
    stack: ['Python', 'FastAPI', 'Redis', 'Docker'],
    description: 'A movie seat booking service demonstrating race conditions. Uses Redis (SET NX PX) and Lua scripts to implement a safe distributed lock across multiple instances.',
    concepts: ['Distributed locking', 'Race conditions', 'Atomic operations', 'Lua scripting'],
    path: 'learning/system-design/distributed-locking',
  },
  {
    id: 'timetravel-notes',
    title: 'TimeTravel Notes (Undo/Redo)',
    date: 'Sept 19',
    category: 'React',
    stack: ['React', 'Vite'],
    description: 'A markdown editor with full undo/redo history using useReducer and the Memento pattern. Includes debounced state commits and keyboard shortcuts.',
    concepts: ['useReducer', 'Memento pattern', 'Debouncing', 'State immutability'],
    path: 'learning/react/timetravel-notes',
  },
  // Sept 20
  {
    id: 'blue-green-deploy',
    title: 'Blue-Green Deployment Simulator',
    date: 'Sept 20',
    category: 'System Design',
    stack: ['Docker', 'Nginx', 'Python'],
    description: 'A simulator demonstrating zero-downtime deployments using Docker and Nginx. Re-routes traffic instantly between blue and green containers with zero dropped requests via graceful reload.',
    concepts: ['Zero-downtime deploys', 'Nginx reverse proxy', 'Load balancing', 'Graceful reload'],
    path: 'learning/system-design/blue-green',
  },
  {
    id: 'angular-dynamic-form',
    title: 'Dynamic Form Builder',
    date: 'Sept 20',
    category: 'Angular',
    stack: ['Angular 18', 'Reactive Forms'],
    description: 'A data-driven Angular app that generates validated Reactive Forms strictly from a JSON schema. Uses dynamic components and custom synchronous validators.',
    concepts: ['Reactive Forms', 'FormGroup', 'Custom Validators', 'Data-driven UI'],
    path: 'learning/angular/dynamic-form',
  },
  {
    id: 'fenwick-tree',
    title: 'Analytics Counter (Fenwick Tree)',
    date: 'Sept 20',
    category: 'DSA',
    stack: ['Python'],
    description: 'A real-time analytics counter powered by a Fenwick Tree (Binary Indexed Tree) built from scratch. Achieves O(log N) for both point updates and prefix-sum queries via bit manipulation.',
    concepts: ['Fenwick Tree', 'Bit manipulation', 'O(log N) Prefix Sums', 'Range queries'],
    path: 'learning/dsa/fenwick-tree',
  },
  // Sept 21
  {
    id: 'jobhunt-tracker',
    title: 'JobHunt Tracker (Angular Interceptors)',
    date: 'Sept 21',
    category: 'Angular',
    stack: ['Angular 18', 'RxJS'],
    description: 'A job application tracker demonstrating Reactive Forms with custom synchronous validators, and HTTP Interceptor functions for managing global loading states and request logging.',
    concepts: ['Reactive Forms', 'HTTP Interceptors', 'Custom Validators', 'RxJS'],
    path: 'learning/angular/jobhunt-tracker',
  },
  {
    id: 'segment-tree',
    title: 'Stock Range Analyzer (Segment Tree)',
    date: 'Sept 21',
    category: 'DSA',
    stack: ['Python'],
    description: 'A custom Segment Tree implementation designed to answer O(log N) range-max queries and handle point updates. Tested rigorously against a brute-force oracle.',
    concepts: ['Segment Tree', 'Divide & Conquer', 'Range Queries', 'Lazy Propagation'],
    path: 'learning/dsa/segment-tree',
  },
  // Sept 22
  {
    id: 'auth-interceptor',
    title: 'Auto-Refreshing Auth Interceptor',
    date: 'Sept 22',
    category: 'Angular',
    stack: ['Angular 18', 'RxJS'],
    description: 'An Angular functional interceptor that silently catches expired JWT token (401) errors, refreshes the token behind the scenes, and retries the original request. Includes RxJS locks to prevent concurrent refreshes.',
    concepts: ['HTTP Interceptors', 'JWT Refresh', 'RxJS switchMap', 'Concurrent Request Locking'],
    path: 'learning/angular/auth-interceptor',
  },
  // Sept 23
  {
    id: 'k8s-hpa',
    title: 'Kubernetes Autoscaler (HPA)',
    date: 'Sept 23',
    category: 'System Design',
    stack: ['Kubernetes', 'Minikube', 'Python', 'Docker'],
    description: 'A Kubernetes Horizontal Pod Autoscaler implementation scaling dynamically based on live CPU usage tracking via metrics-server.',
    concepts: ['Kubernetes HPA', 'Load testing', 'metrics-server', 'Resource Limits'],
    path: 'learning/system-design/k8s-hpa',
  },
  {
    id: 'async-task-queue',
    title: 'Async Task Queue (Worker Pool)',
    date: 'Sept 23',
    category: 'Python',
    stack: ['Python', 'asyncio', 'FastAPI'],
    description: 'A background job queue mimicking Celery/SQS. Utilizes asyncio.Queue and a concurrent worker pool with exponential backoff for failed tasks.',
    concepts: ['asyncio', 'Producer/Consumer', 'Worker Pool', 'Exponential Backoff'],
    path: 'learning/python/async-task-queue',
  },
  {
    id: 'median-tracker',
    title: 'Real-Time Median Tracker',
    date: 'Sept 23',
    category: 'DSA',
    stack: ['Python'],
    description: 'A streaming median calculator leveraging the two-heaps pattern (min-heap + max-heap) to deliver O(log N) inserts and O(1) median reads, demonstrating why percentiles beat averages for latency monitoring.',
    concepts: ['Two-Heaps Pattern', 'Streaming Data', 'Percentiles vs Averages', 'Amortized O(log N)'],
    path: 'learning/dsa/median-tracker',
  },
  // Sept 24
  {
    id: 'stock-ticker',
    title: 'Real-Time Stock Dashboard',
    date: 'Sept 24',
    category: 'Angular',
    stack: ['Angular 18', 'RxJS', 'TypeScript'],
    description: 'A live-updating mock stock dashboard using RxJS Observables to stream data. Implements debounceTime for search and lifecycle-safe unsubscription using takeUntil.',
    concepts: ['RxJS Streams', 'BehaviorSubject', 'debounceTime', 'takeUntil cleanup'],
    path: 'learning/angular/stock-ticker',
  },
  // Sept 25
  {
    id: 'crypto-ticker',
    title: 'Live Crypto Ticker Dashboard',
    date: 'Sept 25',
    category: 'Angular',
    stack: ['Angular 18', 'RxJS', 'HttpClient'],
    description: 'A live-updating crypto dashboard that polls a REST API using RxJS interval() and switchMap() to prevent race conditions, and pairwise() to compare previous and current prices.',
    concepts: ['RxJS switchMap', 'RxJS pairwise', 'API Polling', 'Hot vs Cold Observables'],
    path: 'learning/angular/crypto-ticker',
  },
  // Sept 26
  {
    id: 'market-ticker',
    title: 'Live Market Ticker Dashboard',
    date: 'Sept 26',
    category: 'Vue',
    stack: ['Vue 3', 'Composition API', 'SVG'],
    description: 'A Vue 3 dashboard tracking simulated stock prices using the Composition API. Uses a custom composable for reactive intervals, computed properties for price direction, and renders an inline SVG sparkline per stock. Features pause/resume and strict onUnmounted lifecycle cleanup.',
    concepts: ['Composables', 'SVG Sparklines', 'computed vs methods', 'Lifecycle Cleanup'],
    path: 'learning/vue/market-ticker',
  },
  // Sept 27
  {
    id: 'distributed-tracing',
    title: 'Trace the Request (OpenTelemetry)',
    date: 'Sept 27',
    category: 'System Design',
    stack: ['Python', 'FastAPI', 'Jaeger', 'Docker'],
    description: 'A distributed tracing setup with two microservices instrumented using OpenTelemetry. Traces propagate via W3C traceparent headers and are visualized in a Jaeger UI waterfall.',
    concepts: ['Distributed Tracing', 'OpenTelemetry', 'Jaeger', 'Context Propagation'],
    path: 'learning/system-design/distributed-tracing',
  },
  {
    id: 'vue-smart-form',
    title: 'Smart Form Composable',
    date: 'Sept 27',
    category: 'Vue',
    stack: ['Vue 3', 'Composition API', 'TypeScript'],
    description: 'A reusable Vue composable (useForm) that manages form state and performs debounced async validation. Includes AbortController logic to prevent race conditions during rapid typing.',
    concepts: ['Composables', 'Debouncing', 'AbortController', 'Race Conditions'],
    path: 'learning/vue/smart-form',
  },
  {
    id: 'trapping-rain-water',
    title: 'Trapping Rain Water Visualizer',
    date: 'Sept 27',
    category: 'DSA',
    stack: ['Python'],
    description: 'An O(n) time and O(1) space two-pointer solution to the Trapping Rain Water problem, complete with an ASCII art elevation map visualizer and complexity benchmarks.',
    concepts: ['Two-Pointer Pattern', 'Invariants', 'ASCII Visualization', 'Array Preprocessing'],
    path: 'learning/dsa/trapping-rain-water',
  },
  // Sept 28
  {
    id: 'saga-pattern',
    title: 'Saga Pattern Simulator',
    date: 'Sept 28',
    category: 'System Design',
    stack: ['Python'],
    description: 'A simulation of the Saga pattern for distributed transactions across microservices. Implements an orchestrator that manages forward execution and reverse compensating transactions on failure.',
    concepts: ['Distributed Transactions', 'Compensating Transactions', 'Orchestration vs Choreography', 'Eventual Consistency'],
    path: 'learning/system-design/saga-pattern',
  },
  {
    id: 'vue-use-fetch',
    title: 'useFetch with SWR Caching',
    date: 'Sept 28',
    category: 'Vue',
    stack: ['Vue 3', 'Composition API', 'TypeScript'],
    description: 'A custom Vue composable that caches API responses in memory, serves stale data instantly while revalidating in the background, handles retries with exponential backoff, and cancels stale requests using AbortController.',
    concepts: ['Stale-While-Revalidate', 'Exponential Backoff', 'AbortController', 'Composables'],
    path: 'learning/vue/use-fetch',
  },
  {
    id: 'merge-k-logs',
    title: 'Merge K Sorted Logs (Min-Heap)',
    date: 'Sept 28',
    category: 'DSA',
    stack: ['Python', 'heapq'],
    description: 'A memory-efficient streaming log aggregator that merges multiple chronologically sorted log files into a single unified stream using a min-heap, achieving O(N log k) time complexity.',
    concepts: ['Min-Heap', 'K-Way Merge', 'External Merge Sort', 'Time Complexity'],
    path: 'learning/dsa/merge-k-logs',
  },
  // Sept 29
  {
    id: 'cache-aside',
    title: 'Cache-Aside API & Stampede Prevention',
    date: 'Sept 29',
    category: 'System Design',
    stack: ['Python', 'FastAPI', 'Redis', 'Docker'],
    description: 'A containerized API implementing the cache-aside pattern with Redis. Includes TTL expiration and single-flight locking (Promises/Futures) to completely prevent cache stampedes (thundering herd) under heavy concurrent load.',
    concepts: ['Cache-Aside', 'Redis', 'TTL', 'Cache Stampede', 'Single-flight Locking'],
    path: 'learning/system-design/cache-aside',
  },
  {
    id: 'kanban-board',
    title: 'Drag & Drop Kanban Board',
    date: 'Sept 29',
    category: 'Vue',
    stack: ['Vue 3', 'Pinia', 'HTML5 Drag & Drop'],
    description: 'A Trello-style Kanban board built with Vue 3 and Pinia. Features native HTML5 drag-and-drop for moving cards between columns, normalized state shape for O(1) updates, and automatic localStorage persistence via Pinia subscriptions.',
    concepts: ['State Normalization', 'Pinia Subscriptions', 'Native Drag-and-Drop', 'localStorage'],
    path: 'learning/vue/kanban-board',
  },
  {
    id: 'trie-autocomplete',
    title: 'Trie Autocomplete Engine',
    date: 'Sept 29',
    category: 'DSA',
    stack: ['Python'],
    description: 'A search autocomplete engine powered by a custom Trie (prefix tree). Supports O(L) insertion and prefix matching, with frequency-weighted suggestions to rank the most relevant words first.',
    concepts: ['Trie (Prefix Tree)', 'DFS Tree Traversal', 'O(L) Complexity', 'Weighted Suggestions'],
    path: 'learning/dsa/trie-autocomplete',
  },
  // Sept 30
  {
    id: 'bulkhead-pattern',
    title: 'Bulkhead Pattern & Resource Isolation',
    date: 'Sept 30',
    category: 'System Design',
    stack: ['Python', 'ThreadPoolExecutor'],
    description: 'A resiliency simulation proving how a single slow dependency can starve an entire system of resources. Implements the Bulkhead pattern using isolated thread pools to guarantee healthy services remain fast.',
    concepts: ['Resource Isolation', 'Cascading Failures', 'ThreadPool Limits', 'Bulkhead vs Circuit Breaker'],
    path: 'learning/system-design/bulkhead-pattern',
  },
  {
    id: 'optimistic-ui',
    title: 'Optimistic UI Hook',
    date: 'Sept 30',
    category: 'React',
    stack: ['React', 'TypeScript', 'Vite'],
    description: 'A custom React hook that instantly updates the UI before the server responds, providing a snappy user experience. Features seamless rollback on network failure and AbortController to cancel stale requests during race conditions.',
    concepts: ['Optimistic Updates', 'Rollbacks', 'Eventual Consistency', 'Race Conditions'],
    path: 'learning/react/optimistic-ui',
  },
  {
    id: 'monotonic-stack',
    title: 'Stock Span Analyzer (Monotonic Stack)',
    date: 'Sept 30',
    category: 'DSA',
    stack: ['Python'],
    description: 'An amortized O(n) solution to the Online Stock Span and Next Greater Element problems. Uses a decreasing monotonic stack to efficiently track running constraints without nested loops.',
    concepts: ['Monotonic Stack', 'Amortized Analysis', 'Oracle Testing', 'Next Greater Element'],
    path: 'learning/dsa/monotonic-stack',
  },
  // Oct 2
  {
    id: 'grpc-microservices',
    title: 'gRPC Order & Inventory Microservices',
    date: 'Oct 2',
    category: 'System Design',
    stack: ['Python', 'gRPC', 'Protocol Buffers'],
    description: 'Two communicating microservices built with gRPC and Protocol Buffers. Demonstrates strict typed contracts, unary RPCs, and server-streaming for high-performance internal service-to-service communication.',
    concepts: ['gRPC', 'Protocol Buffers', 'Server Streaming', 'Microservice Communication'],
    path: 'learning/system-design/grpc-microservices',
  },
  {
    id: 'react-compound-components',
    title: 'Build-Your-Own UI Kit (Compound Components)',
    date: 'Oct 2',
    category: 'React',
    stack: ['React', 'TypeScript', 'Context API'],
    description: 'A reusable UI kit (Tabs and Accordion) built using the Compound Component pattern. Demonstrates advanced React component design, relying on Context to implicitly share state and avoid prop drilling.',
    concepts: ['Compound Components', 'Context API', 'Prop Drilling', 'Component Composition'],
    path: 'learning/react/compound-components',
  },
  {
    id: 'daily-temperatures',
    title: 'Daily Temperatures (Monotonic Stack)',
    date: 'Oct 2',
    category: 'DSA',
    stack: ['Python'],
    description: 'An optimal O(n) algorithmic solution to the classic "Next Warmer Day" problem using a decreasing monotonic stack. Validated extensively against a brute-force oracle via property testing.',
    concepts: ['Monotonic Stack', 'Amortized O(n)', 'Oracle Testing'],
    path: 'learning/dsa/daily-temperatures',
  },
  // Oct 3
  {
    id: 'idempotency-keys',
    title: 'Idempotency Keys for Payment API',
    date: 'Oct 3',
    category: 'System Design',
    stack: ['Python', 'FastAPI', 'Redis', 'Docker'],
    description: 'A payment API that guarantees exactly-once charge processing using client-generated idempotency keys backed by Redis. Uses atomic SET NX EX to prevent race conditions where concurrent duplicate requests could double-charge a card.',
    concepts: ['Idempotency', 'SET NX Atomic Lock', 'Race Conditions', 'TTL Tradeoffs'],
    path: 'learning/system-design/idempotency-keys',
  },
  // Oct 4
  {
    id: 'postgres-read-replica',
    title: 'Read Replica Relay (Postgres WAL Streaming)',
    date: 'Oct 4',
    category: 'System Design',
    stack: ['PostgreSQL', 'Docker Compose', 'Python', 'psycopg2'],
    description: 'PostgreSQL primary-replica cluster running streaming replication via WAL. Includes a Python smart query router separating write/read traffic with Read-Your-Own-Writes session consistency and a real-time lag benchmark.',
    concepts: ['Streaming Replication', 'WAL', 'Query Routing', 'Read-Your-Own-Writes', 'Replication Lag'],
    path: 'learning/system-design/postgres-read-replica',
  },
  {
    id: 'optimistic-comments',
    title: 'Optimistic Comments Feed (React 19)',
    date: 'Oct 4',
    category: 'React',
    stack: ['React', 'TypeScript', 'Vite'],
    description: 'A modern comment feed built with React 19 native useOptimistic and useTransition hooks. Provides instant feedback with pending opacity, automatic error rollback, inline retries, and optimistic deletions.',
    concepts: ['useOptimistic', 'useTransition', 'Error Rollback', 'Compensating Transactions'],
    path: 'learning/react/optimistic-comments',
  },
  // Oct 7
  {
    id: 'substring-sliding-window',
    title: 'Substring Sliding Window Toolkit',
    date: 'Oct 7',
    category: 'DSA',
    stack: ['Python', 'CLI', 'pytest'],
    description: 'A modular toolkit solving three classic sliding window problems: longest substring without repeats, k-distinct characters, and minimum window substring. Includes step-by-step bracket visualizers and empirical benchmarks.',
    concepts: ['Sliding Window', 'Two Pointers', 'Shrink-while-valid', 'Shrink-while-invalid', 'Amortized O(n)'],
    path: 'learning/dsa/substring-sliding-window',
  },
  // Oct 8
  {
    id: 'connection-pool-backpressure',
    title: 'Connection Pool & Backpressure Simulator',
    date: 'Oct 8',
    category: 'System Design',
    stack: ['Python', 'threading', 'pytest'],
    description: 'A bounded connection pool over a fake slow database, load-tested with 50 concurrent requests against 5 slots. Compares timeout backpressure with queue-length load shedding and reports wait times and failure rates.',
    concepts: ['Connection Pooling', 'Backpressure', 'Load Shedding', 'Timeouts', 'Graceful Degradation'],
    path: 'learning/system-design/connection-pool-backpressure',
  },
  {
    id: 'rbac-demo',
    title: 'Angular RBAC Route Guards + Lazy Admin',
    date: 'Oct 8',
    category: 'Angular',
    stack: ['Angular 18', 'TypeScript', 'Signals', 'Karma'],
    description: 'Public, user and admin routes protected by functional CanActivateFn guards over a signal-based AuthService. The admin component is lazy-loaded into its own chunk, with guard unit tests per role.',
    concepts: ['Functional Guards', 'RBAC', 'Signals', 'Lazy Loading', 'Code Splitting'],
    path: 'learning/angular/rbac-demo',
  },
  {
    id: 'n-queens-visualizer',
    title: 'N-Queens Backtracking Visualizer',
    date: 'Oct 8',
    category: 'DSA',
    stack: ['Python', 'CLI', 'pytest'],
    description: 'Solves N-Queens while tracing every placement, dead end and backtrack on an ASCII board, then counts solutions and backtracks. Includes an O(1)-check bitmask solver that is about 45x faster at N=10.',
    concepts: ['Backtracking', 'Recursion', 'Pruning', 'Bitmasking', 'Exponential Search'],
    path: 'learning/dsa/n-queens-visualizer',
  },
  // Oct 9
  {
    id: 'outbox-pattern',
    title: 'Transactional Outbox Pattern',
    date: 'Oct 9',
    category: 'System Design',
    stack: ['Python', 'SQLite', 'pytest'],
    description: 'An order service that writes the order and its event in one transaction, with a poller that publishes to a fake broker. Demonstrates crash survival, at-least-once duplicates with an idempotent consumer, and retry limits with a needs-review state.',
    concepts: ['Dual-Write Problem', 'Outbox Pattern', 'At-Least-Once Delivery', 'Idempotent Consumer', 'Eventual Consistency'],
    path: 'learning/system-design/outbox-pattern',
  },
  {
    id: 'survey-builder',
    title: 'Angular Survey Builder',
    date: 'Oct 9',
    category: 'Angular',
    stack: ['Angular 18', 'TypeScript', 'Reactive Forms', 'Karma'],
    description: 'Runtime-editable survey form using Reactive Forms with a FormArray of questions and a nested FormArray of options, plus a custom array-level validator requiring at least two choice options.',
    concepts: ['Reactive Forms', 'FormArray', 'Custom Validators', 'Standalone Components', 'Dynamic Forms'],
    path: 'learning/angular/survey-builder',
  },
  {
    id: 'org-chart-lca',
    title: 'Org Chart Lowest Common Ancestor',
    date: 'Oct 9',
    category: 'DSA',
    stack: ['Python', 'CLI', 'pytest'],
    description: 'Finds the closest shared manager of two employees in an N-ary tree using path-to-root, recursion and binary lifting, cross-validated on randomized trees, plus a BST special case.',
    concepts: ['Tree Recursion', 'LCA', 'Binary Lifting', 'N-ary Trees', 'Cross-Validation Testing'],
    path: 'learning/dsa/org-chart-lca',
  },
];

// ─── Category style map ───────────────────────────────────────────────────────
const categoryStyles: Record<Category, string> = {
  'System Design': 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300',
  'React':         'bg-cyan-100 text-cyan-700 dark:bg-cyan-900 dark:text-cyan-300',
  'Vue':           'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300',
  'Angular':       'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300',
  'Python':        'bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300',
  'DSA':           'bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300',
};

const maturityLabels: Record<number, { label: string; color: string }> = {
  1: { label: 'Prototype', color: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300' },
  2: { label: 'Engineering', color: 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300' },
  3: { label: 'Production', color: 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300' },
  4: { label: 'Scale', color: 'bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300' },
  5: { label: 'Expert', color: 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300' },
};

export default function Projects() {
  return (
    <div className="space-y-16">

      {/* ── Daily Builds ────────────────────────────────────────────────────── */}
      <section className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold mb-2">Daily Builds</h1>
          <p className="text-gray-600 dark:text-gray-400">
            {dailyProjects.length} hands-on projects built daily — one system design, one frontend, one DSA.
            Each demonstrates a concept in working code, not just theory.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {dailyProjects.map((project) => (
            <article
              key={project.id}
              className="p-5 rounded-xl border border-gray-200 dark:border-gray-800 hover:border-gray-400 dark:hover:border-gray-600 transition-colors flex flex-col gap-3"
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-base font-semibold leading-snug">{project.title}</h2>
                <span className={`shrink-0 px-2 py-0.5 rounded text-xs font-medium ${categoryStyles[project.category]}`}>
                  {project.category}
                </span>
              </div>

              {/* Date */}
              <p className="text-xs text-gray-400 dark:text-gray-500">{project.date}</p>

              {/* Description */}
              <p className="text-sm text-gray-600 dark:text-gray-400 flex-1">{project.description}</p>

              {/* Concepts */}
              <div className="flex flex-wrap gap-1.5">
                {project.concepts.map((c) => (
                  <span
                    key={c}
                    className="px-1.5 py-0.5 text-xs rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400"
                  >
                    {c}
                  </span>
                ))}
              </div>

              {/* Stack */}
              <div className="flex flex-wrap gap-1.5 pt-1 border-t border-gray-100 dark:border-gray-800">
                {project.stack.map((tech) => (
                  <span
                    key={tech}
                    className="px-2 py-0.5 text-xs rounded-md bg-gray-50 dark:bg-gray-900 text-gray-500 dark:text-gray-400 border border-gray-200 dark:border-gray-700"
                  >
                    {tech}
                  </span>
                ))}
              </div>

              {/* Path */}
              <p className="text-xs text-gray-400 dark:text-gray-600 font-mono truncate">{project.path}</p>
            </article>
          ))}
        </div>
      </section>

      {/* ── Flagship Projects ────────────────────────────────────────────────── */}
      <section className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold mb-2">Flagship Projects</h2>
          <p className="text-gray-600 dark:text-gray-400">
            10 production-grade projects demonstrating senior-level engineering across the full stack.
          </p>
        </div>

        <div className="grid gap-6">
          {flagshipProjects.map((project) => {
            const maturity = maturityLabels[project.maturity];
            return (
              <article
                key={project.id}
                className="p-6 rounded-xl border border-gray-200 dark:border-gray-800 hover:border-gray-400 dark:hover:border-gray-600 transition-colors"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 mb-3">
                  <h3 className="text-xl font-semibold">{project.title}</h3>
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${maturity.color}`}>
                      {maturity.label}
                    </span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {project.level}
                    </span>
                  </div>
                </div>
                <p className="text-gray-600 dark:text-gray-400 mb-4">{project.description}</p>
                <div className="flex flex-wrap gap-2">
                  {project.stack.map((tech) => (
                    <span
                      key={tech}
                      className="px-2 py-1 text-xs rounded-md bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300"
                    >
                      {tech}
                    </span>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      </section>

    </div>
  );
}
