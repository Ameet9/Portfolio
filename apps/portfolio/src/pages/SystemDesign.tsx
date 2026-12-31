import { Link } from 'react-router-dom';
import { course } from '../data/book/course';

// ─── Data ─────────────────────────────────────────────────────────────────────

interface CaseStudy {
  id: string;
  title: string;
  date: string;
  pattern: string;
  problem: string;
  architecture: string;
  keyInsight: string;
  stack: string[];
  concepts: string[];
  path: string;
}

const caseStudies: CaseStudy[] = [
  {
    id: 'postgres-read-replica',
    title: 'Read Replica Relay (Postgres WAL Streaming)',
    date: 'Oct 4',
    pattern: 'Database Replication & Scaling',
    problem: 'How do you scale a database that is overwhelmed by high-volume read queries without compromising write integrity or falling victim to replication lag anomalies?',
    architecture: 'Two PostgreSQL 16 nodes (Primary and Standby Replica) connected via physical Write-Ahead Log (WAL) streaming. A Python smart router (psycopg2) inspects incoming SQL, sending writes to the Primary and reads to the Replica. Crucially, it tracks write timestamps per session to provide Read-Your-Own-Writes causal consistency by temporarily pinning reads to the Primary during the replication lag window.',
    keyInsight: 'Read scaling isn\'t just adding replicas; it\'s managing the eventual consistency gap. Without Read-Your-Own-Writes pinning, a user creates a comment, the page refreshes, and their comment disappears because the read hit a lagging replica. Smart query routing bridges developer expectations with distributed database realities.',
    stack: ['PostgreSQL', 'Docker Compose', 'Python', 'psycopg2'],
    concepts: ['Physical WAL Streaming', 'pg_basebackup', 'Query Routing', 'Read-Your-Own-Writes', 'Replication Lag'],
    path: 'learning/system-design/postgres-read-replica',
  },
  {
    id: 'idempotency-keys',
    title: 'Idempotency Keys for Payment API',
    date: 'Oct 3',
    pattern: 'API Safety / Idempotency',
    problem: 'How do you prevent a payment API from charging a credit card twice when the client retries a request due to a network timeout or dropped connection?',
    architecture: 'A FastAPI endpoint validates a client-generated Idempotency-Key header. On first request, it atomically claims the key in Redis using SET NX EX (set-if-not-exists with a 30s TTL lock). If a concurrent duplicate arrives before the first completes, it polls Redis briefly until the final result appears. The completed response is stored with a 24h TTL for future replays.',
    keyInsight: 'The naive "check then write" pattern is broken under concurrency — two requests can both pass the check before either writes. The atomic SET NX command is the fix: it combines "does this key exist?" and "claim it" into a single Redis operation that only one caller can win, no matter how many arrive simultaneously.',
    stack: ['Python', 'FastAPI', 'Redis', 'Docker'],
    concepts: ['Idempotency Keys', 'SET NX Atomic Lock', 'Race Conditions', 'TTL Tradeoffs'],
    path: 'learning/system-design/idempotency-keys',
  },
  {
    id: 'grpc-microservices',
    title: 'gRPC Order & Inventory Microservices',
    date: 'Oct 2',
    pattern: 'Microservice Communication',
    problem: 'How do you connect internal microservices in a way that guarantees strict data contracts and high-performance parsing, rather than relying on brittle JSON over slow HTTP/1.1 connections?',
    architecture: 'Two microservices communicating natively via gRPC over HTTP/2. The contract is defined in a .proto file, enforcing strict types. Includes both a standard Unary RPC call and a Server-Streaming RPC call for pushing live updates to the client.',
    keyInsight: 'JSON is for humans, binary is for machines. By using Protocol Buffers and gRPC, internal service communication becomes strictly typed and incredibly fast, completely eliminating an entire class of serialization and field-name bugs.',
    stack: ['Python', 'gRPC', 'Protocol Buffers'],
    concepts: ['gRPC', 'Protocol Buffers', 'Server Streaming', 'Microservice Boundaries'],
    path: 'learning/system-design/grpc-microservices',
  },
  {
    id: 'bulkhead-pattern',
    title: 'Bulkhead Pattern & Resource Isolation',
    date: 'Sept 30',
    pattern: 'Resilience / Fault Tolerance',
    problem: 'How do you prevent a single slow dependency (e.g. a flaky payment gateway) from eating all your server threads and bringing down completely unrelated, healthy endpoints?',
    architecture: 'Two Python simulations side-by-side. The naive approach uses a single shared ThreadPoolExecutor where slow requests quickly monopolize the workers. The resilient approach uses the Bulkhead Pattern—assigning isolated ThreadPoolExecutors to different dependencies so failure is physically partitioned.',
    keyInsight: 'Resiliency isn\'t just about retrying failures; it\'s about containing the blast radius. Just like a ship\'s watertight compartments, resource isolation guarantees that one leaky abstraction won\'t sink the entire server.',
    stack: ['Python', 'ThreadPoolExecutor'],
    concepts: ['Bulkhead Pattern', 'Resource Starvation', 'Little\'s Law', 'Cascading Failures'],
    path: 'learning/system-design/bulkhead-pattern',
  },
  {
    id: 'cache-aside',
    title: 'Cache-Aside API & Stampede Prevention',
    date: 'Sept 29',
    pattern: 'Caching Strategies',
    problem: 'How do you speed up a read-heavy API that hits a slow database, and how do you prevent the database from collapsing if the cache expires during a massive traffic spike?',
    architecture: 'A FastAPI service fronted by Redis. It implements the cache-aside pattern: the app checks Redis, falls back to the database on a miss, and populates Redis with a TTL. To prevent cache stampedes, it uses in-memory Futures (single-flight locking) so concurrent requests for a missing key wait on the first request rather than hammering the database.',
    keyInsight: 'Caching is easy; cache invalidation and thundering herds are hard. Single-flight locking ensures that no matter how much concurrent traffic hits an expired key, the underlying database only ever sees a single query.',
    stack: ['Python', 'FastAPI', 'Redis', 'Docker'],
    concepts: ['Cache-Aside', 'TTL', 'Cache Stampede', 'Single-flight Locking'],
    path: 'learning/system-design/cache-aside',
  },
  {
    id: 'saga-pattern',
    title: 'Saga Pattern Simulator',
    date: 'Sept 28',
    pattern: 'Distributed Transactions',
    problem: 'How do you maintain data consistency across Order, Payment, and Inventory microservices when you can\'t use a single ACID database transaction?',
    architecture: 'An Orchestrator executes a state machine of steps. Each step provides an execute() and a compensate() function. As steps succeed, they are pushed to a stack. If a step fails, the orchestrator pops from the stack and runs the compensate() functions in reverse order.',
    keyInsight: 'Distributed systems trade strict consistency for availability and eventual consistency. By providing idempotent compensating transactions, the system can gracefully rollback partial successes without holding brittle cross-network database locks.',
    stack: ['Python'],
    concepts: ['Compensating Transactions', 'Orchestration', 'Eventual Consistency', 'Idempotency'],
    path: 'learning/system-design/saga-pattern',
  },
  {
    id: 'distributed-tracing',
    title: 'Trace the Request (OpenTelemetry)',
    date: 'Sept 27',
    pattern: 'Observability / Distributed Tracing',
    problem: 'When a user request touches 5 different microservices and is slow, how do you figure out exactly which service caused the delay without manually cross-referencing logs across machines?',
    architecture: 'Two FastAPI services (order-service and inventory-service) auto-instrumented with OpenTelemetry. A traceparent header (carrying trace ID and span ID) is propagated via httpx. Spans are batched and exported to a Jaeger backend where they are visualized as a single waterfall.',
    keyInsight: 'Logs tell you what happened, metrics tell you if something is wrong, but traces tell you WHERE something is wrong in a complex topology. The magic of context propagation is that the downstream service seamlessly attaches its local work as a "child" span to the original request.',
    stack: ['Python', 'OpenTelemetry', 'Jaeger', 'FastAPI'],
    concepts: ['Traceparent headers', 'Spans vs Traces', 'Context Propagation', 'Jaeger Waterfall'],
    path: 'learning/system-design/distributed-tracing',
  },
  {
    id: 'token-bucket',
    title: 'Token Bucket Rate Limiter',
    date: 'Sept 9',
    pattern: 'Rate Limiting',
    problem: 'How do you stop one API client from sending 10,000 requests per second while allowing legitimate burst traffic?',
    architecture: 'Flask API → Redis (atomic Lua script) → Allow/Reject middleware. Lua script atomically reads token count + timestamp, calculates refill based on elapsed time, decrements if available, rejects with 429 if empty.',
    keyInsight: 'Token refill is computed lazily at request time (not by a background cron), avoiding the need for a separate scheduler process. The Lua script runs atomically on Redis, eliminating TOCTOU race conditions in distributed deployments.',
    stack: ['Python', 'Flask', 'Redis', 'Docker'],
    concepts: ['Token bucket algorithm', 'Atomic Lua scripts', 'Race conditions (TOCTOU)', 'HTTP 429 + Retry-After'],
    path: 'learning/system-design/rate-limiter',
  },
  {
    id: 'nginx-lb',
    title: 'Nginx Load Balancer ("Two Behind One")',
    date: 'Sept 10',
    pattern: 'Horizontal Scaling',
    problem: 'What is the first step in scaling an API that gets too much traffic for one server?',
    architecture: 'Client → Nginx (upstream block, round-robin) → [Flask Instance 1 | Flask Instance 2]. Each instance reports its SERVER_NAME env var in the response so you can visually confirm the load balancer is distributing traffic.',
    keyInsight: 'Statelessness is the precondition for this to work. Both instances run the same image with different env vars — this mirrors real production fleets. Health check config (max_fails, fail_timeout) makes Nginx stop routing to a failed instance automatically.',
    stack: ['Python', 'Flask', 'Nginx', 'Docker'],
    concepts: ['Round-robin vs least-connections', 'Health checks', 'Reverse proxy vs load balancer', 'Stateless services'],
    path: 'learning/system-design/load-balancer',
  },
  {
    id: 'redis-rate-limiter',
    title: 'Redis-Backed Rate Limiter (Distributed)',
    date: 'Sept 11',
    pattern: 'Rate Limiting (Distributed)',
    problem: 'How do you enforce a shared rate limit across multiple API server instances?',
    architecture: 'Same token bucket as before, but built to demonstrate WHY Redis is needed. Running two API instances: in-memory counters let each instance track its own quota independently (2× the allowed rate). Redis provides a single shared counter all instances agree on.',
    keyInsight: 'This is the core "distributed state" lesson — per-instance memory cannot be the source of truth in a horizontally scaled system. Redis is the neutral shared store. Lua atomicity prevents the race condition where two servers simultaneously read "1 token remaining" and both proceed.',
    stack: ['Python', 'Flask', 'Redis', 'Docker'],
    concepts: ['Shared vs local state', 'Lua atomicity', 'Fail-open vs fail-closed', 'Redis HA (Sentinel/Cluster)'],
    path: 'learning/system-design/redis-rate-limiter',
  },
  {
    id: 'serverless-notes',
    title: 'Serverless Notes API (LocalStack)',
    date: 'Sept 12',
    pattern: 'Serverless Architecture',
    problem: 'How does serverless (Lambda + API Gateway) differ from containers, and when would you NOT choose it?',
    architecture: 'Client → API Gateway (HTTP routes) → Lambda (lambda_handler contract) → DynamoDB. LocalStack fakes all AWS services locally. API Gateway translates HTTP method/path into the event dict Lambda receives.',
    keyInsight: 'Lambda is stateless and ephemeral — AWS may spin up a fresh instance per request and discard it after. Cold starts (100ms–1s latency) happen when no instance is warm. Anything stateful MUST live outside the function (DynamoDB, S3, Redis). Unit tests run against the handler directly, no AWS needed.',
    stack: ['Python', 'AWS Lambda', 'API Gateway', 'LocalStack', 'DynamoDB'],
    concepts: ['Lambda handler contract', 'Cold starts', 'Provisioned concurrency', 'Pay-per-invocation model'],
    path: 'learning/system-design/serverless-notes',
  },
  {
    id: 'rabbitmq-pipeline',
    title: 'RabbitMQ Order Processing Pipeline',
    date: 'Sept 13',
    pattern: 'Async Processing / Message Queue',
    problem: 'How do you accept user requests instantly without blocking on slow downstream work like payment processing or email sending?',
    architecture: 'FastAPI (POST /orders → 202 Accepted) → RabbitMQ exchange → orders queue → Worker (consume, process, ack). 20% of orders randomly fail → basic_nack(requeue=False) → Dead-Letter Queue for inspection. prefetch_count=1 ensures fair task distribution across multiple workers.',
    keyInsight: 'The producer\'s job is to accept work fast, not do the work. The 202 pattern decouples user-facing latency from processing time entirely. DLQ is preferable to silent drops (data loss) or infinite retry loops (queue poisoning). Manual ack means a message stays in-flight until the worker explicitly confirms success.',
    stack: ['Python', 'FastAPI', 'RabbitMQ', 'Docker'],
    concepts: ['Producer-consumer decoupling', 'Manual acknowledgment', 'Dead-letter queues', 'prefetch_count / back-pressure'],
    path: 'learning/system-design/order-pipeline',
  },
  {
    id: 'consistent-hashing',
    title: 'Consistent Hashing Ring',
    date: 'Sept 17',
    pattern: 'Data Partitioning / Sharding',
    problem: 'When you have multiple cache or DB servers and add or remove one, how do you avoid re-shuffling almost all your keys?',
    architecture: 'Hash each node (with 150 virtual replicas) onto a 0–2³² ring. For a key lookup, hash the key and walk clockwise to the first node position via bisect (O(log N)). Adding/removing a node only affects the keys between it and its ring neighbor.',
    keyInsight: 'Naive modulo (hash % N) remaps ~80% of keys when N changes by 1. A consistent hash ring remaps only ~1/N keys. Virtual nodes solve the uneven distribution problem by multiplying each server\'s placement points, giving a smooth statistical spread even with few physical servers.',
    stack: ['Python'],
    concepts: ['Consistent hashing', 'Virtual nodes / replicas', 'bisect binary search', 'Blast radius minimization'],
    path: 'learning/system-design/consistent-hashing',
  },
  {
    id: 'circuit-breaker',
    title: 'Circuit Breaker Pattern',
    date: 'Sept 16',
    pattern: 'Resilience / Fault Tolerance',
    problem: 'What happens when a downstream service starts failing or hanging — how do you prevent it from taking down your entire system?',
    architecture: 'Client → CircuitBreaker(state machine) → Flaky Service. Three states: CLOSED (pass through), OPEN (fail fast after threshold failures), HALF_OPEN (test one request after cooldown). Timeouts count as failures. State transitions are logged with timestamps.',
    keyInsight: 'A circuit breaker is NOT a retry mechanism — retries assume the failure is transient and keep hammering (making things worse during real outages). A breaker stops trying altogether, giving the downstream service breathing room to recover. The HALF_OPEN state is the clever part: it tests recovery with exactly one request instead of immediately reopening the floodgates.',
    stack: ['Python', 'Flask'],
    concepts: ['CLOSED/OPEN/HALF_OPEN state machine', 'Fail-fast pattern', 'Cascading failure prevention', 'Timeout as failure'],
    path: 'learning/system-design/circuit-breaker',
  },
  {
    id: 'terraform-localstack',
    title: 'Terraform-in-a-Box (LocalStack)',
    date: 'Sept 15',
    pattern: 'Infrastructure as Code',
    problem: 'How do you reliably provision and manage cloud infrastructure across a team without clicking around manually in the AWS console?',
    architecture: 'Terraform CLI reads main.tf declarative configs and translates them into AWS API calls. LocalStack acts as a drop-in replacement for AWS running locally in Docker, letting us test the whole lifecycle (init → plan → apply → destroy) safely and for free.',
    keyInsight: 'The real magic of IaC is the state file and idempotency. Running `terraform plan` compares the code to the state file to generate a diff before touching real infrastructure. This allows infrastructure changes to go through the exact same PR review process as application code.',
    stack: ['Terraform', 'LocalStack', 'AWS S3', 'Docker'],
    concepts: ['Infrastructure as Code (IaC)', 'Terraform state', 'Idempotency', 'Configuration drift'],
    path: 'learning/system-design/terraform-localstack',
  },
  {
    id: 'k8s-self-healing',
    title: 'Self-Healing Pods with Kubernetes',
    date: 'Sept 14',
    pattern: 'Container Orchestration',
    problem: 'If a server crashes, who restarts it? If traffic spikes, who routes it? How do you maintain "desired state" across a distributed system?',
    architecture: 'Kubernetes runs a continuous control loop (reconciliation loop). A Deployment object declares a desired state of 3 replicas. A Service object provides a stable load-balancing endpoint across the volatile pod IPs using label selectors.',
    keyInsight: 'The core mechanic of Kubernetes is the reconciliation loop. It constantly compares "what is actually running" against "what you declared in YAML". When a pod is manually deleted, the loop sees Actual (2) < Desired (3) and immediately spins up a replacement to heal the system.',
    stack: ['Kubernetes', 'Minikube', 'Docker', 'Python'],
    concepts: ['Reconciliation loop', 'Deployments vs Pods', 'Services', 'Liveness/Readiness probes'],
    path: 'learning/system-design/k8s-self-healing',
  },
  {
    id: 'rabbitmq-order-pipeline',
    title: 'Order Pipeline with a Message Queue (RabbitMQ)',
    date: 'Sept 13',
    pattern: 'Async Processing / Message Queue',
    problem: 'How do you design a system that handles spikes in traffic without falling over, especially when downstream tasks (like payment or email) are slow?',
    architecture: 'A FastAPI Producer accepts orders and instantly returns 202 Accepted while publishing the order to a RabbitMQ exchange. A separate Worker process consumes the queue, executing the slow tasks asynchronously. Dead-letter queues handle persistent failures.',
    keyInsight: 'The producer\'s job is to accept work fast, not do the work. Decoupling via a queue means you can scale the consumers horizontally to churn through a backlog without changing the API, and a crash in the worker doesn\'t drop the user\'s request.',
    stack: ['Python', 'FastAPI', 'RabbitMQ', 'Docker'],
    concepts: ['Producer-consumer decoupling', 'Dead-letter queues', 'Horizontal worker scaling', 'Manual acknowledgments'],
    path: 'learning/system-design/order-pipeline',
  },
  {
    id: 'consistent-hashing',
    title: 'Consistent Hashing Ring Simulator',
    date: 'Sept 18',
    pattern: 'Data Partitioning / Sharding',
    problem: 'If you have N cache servers and assign keys using hash(key) % N, what happens when a new server is added (N+1)? Nearly 100% of keys are remapped to new servers, causing a massive cache stampede.',
    architecture: 'Both servers and keys are hashed onto a circular number line (ring). A key is assigned to the first server it encounters moving clockwise. When a server is added or removed, only its immediate neighbors are affected.',
    keyInsight: 'Virtual nodes (replicas) solve the uneven distribution problem. By assigning each physical server 100+ virtual positions on the ring, the load balances statistically without complex coordination.',
    stack: ['Python', 'FastAPI'],
    concepts: ['Consistent Hashing', 'Virtual Nodes', 'bisect', 'Cache Stampede Prevention'],
    path: 'learning/system-design/consistent-hashing',
  },
  {
    id: 'distributed-locking',
    title: 'LockStep: Distributed Locking with Redis',
    date: 'Sept 19',
    pattern: 'Distributed Concurrency',
    problem: 'How do you prevent two users from booking the same seat/inventory item at the same time when you have multiple server instances?',
    architecture: 'A FastAPI service uses Redis as a shared lock manager. It acquires a lock using atomic SET NX PX commands and releases it safely using a Lua script to verify ownership via a unique token.',
    keyInsight: 'An in-memory threading.Lock() fails because it only locks a single process. You must move the lock to a shared data store (like Redis) that all instances can see.',
    stack: ['Python', 'FastAPI', 'Redis', 'Docker'],
    concepts: ['Distributed Locking', 'Race Conditions', 'SET NX PX', 'Lua Script Atomicity', 'Redlock Algorithm'],
    path: 'learning/system-design/distributed-locking',
  },
  {
    id: 'blue-green-deploy',
    title: 'Blue-Green Deployment Simulator',
    date: 'Sept 20',
    pattern: 'Deployment Strategy',
    problem: 'How do you deploy a new version of your application without dropping any active user requests or causing downtime?',
    architecture: 'Two identical container environments ("blue" and "green") run side-by-side. An Nginx reverse proxy routes 100% of traffic to the active environment. To deploy, you start the new version in the idle environment, run health checks, and then execute a graceful Nginx reload to instantly switch the traffic routing.',
    keyInsight: 'The key is "nginx -s reload", which achieves zero downtime. The master process reads the new config and spawns new workers to handle incoming requests, while existing workers finish their in-flight requests and gracefully shut down.',
    stack: ['Docker Compose', 'Nginx', 'Python'],
    concepts: ['Zero-Downtime', 'Reverse Proxy', 'Graceful Reload', 'Canary vs Blue-Green', 'Expand-Contract DB Pattern'],
    path: 'learning/system-design/blue-green',
  },
  {
    id: 'k8s-hpa',
    title: 'Kubernetes Autoscaler (HPA)',
    date: 'Sept 23',
    pattern: 'Elastic Capacity',
    problem: 'How do you handle sudden spikes in traffic automatically, scaling out capacity when needed and scaling it down to save costs when idle?',
    architecture: 'A Python API runs inside Minikube. A HorizontalPodAutoscaler (HPA) monitors live CPU utilization through the metrics-server. When the CPU usage breaches the 50% target threshold of the requested resources, the HPA controller dynamically modifies the Deployment replica count to add more pods.',
    keyInsight: 'The HPA relies heavily on explicitly defined resource requests. If a pod does not declare its baseline CPU request, the HPA has no denominator to calculate utilization against, and autoscaling will silently fail to trigger.',
    stack: ['Kubernetes', 'Docker', 'Python'],
    concepts: ['Horizontal Pod Autoscaler', 'metrics-server', 'Resource Requests & Limits', 'Load Testing'],
    path: 'learning/system-design/k8s-hpa',
  },
];

const patternStyles: Record<string, string> = {
  'Rate Limiting':        'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  'Rate Limiting (Distributed)': 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  'Horizontal Scaling':   'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  'Async Processing / Message Queue': 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300',
  'Serverless Architecture': 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300',
  'Data Partitioning / Sharding': 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
  'Resilience / Fault Tolerance': 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  'Infrastructure as Code': 'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300',
  'Container Orchestration': 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-900/40 dark:text-fuchsia-300',
  'Elastic Capacity': 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  'Observability / Distributed Tracing': 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300',
  'Distributed Transactions': 'bg-pink-100 text-pink-700 dark:bg-pink-900/40 dark:text-pink-300',
  'Caching Strategies': 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300',
  'Microservice Communication': 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
  'API Safety / Idempotency': 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
  'Database Replication & Scaling': 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300',
};

// ─── Interview topics ─────────────────────────────────────────────────────────
const interviewTopics = [
  {
    title: 'Rate Limiting Deep Dive',
    questions: [
      'Token bucket vs sliding window vs fixed window — trade-offs?',
      'Why Redis over in-memory for distributed rate limiting?',
      'How do you handle race conditions atomically?',
      'What HTTP headers should a rate-limited response include?',
      'Fail-open vs fail-closed when Redis goes down?',
    ],
  },
  {
    title: 'Load Balancing & Scaling',
    questions: [
      'Round-robin vs least-connections — when to use each?',
      'What happens if a backend server goes down?',
      'Why can\'t you load-balance a server storing session data in memory?',
      'What is the difference between a load balancer and a reverse proxy?',
      'How do health checks work?',
    ],
  },
  {
    title: 'Message Queues',
    questions: [
      'Message queue vs pub-sub — key difference?',
      'How do you handle a message that keeps failing?',
      'Why use a queue instead of a background thread?',
      'What is back-pressure and why does prefetch_count matter?',
      'How would you scale workers for 100× order volume?',
    ],
  },
  {
    title: 'Serverless & Cloud',
    questions: [
      'Serverless vs containers vs VMs — trade-offs?',
      'What is a cold start and how do you reduce it?',
      'When would you NOT choose Lambda?',
      'How does API Gateway connect to Lambda?',
      'How do you secure a serverless API?',
    ],
  },
  {
    title: 'Consistent Hashing & Sharding',
    questions: [
      'Why is consistent hashing better than key % N for a distributed cache?',
      'What are virtual nodes and why are they needed?',
      'How would you handle a single hot key overwhelming one node?',
      'How does consistent hashing compare to rendezvous (HRW) hashing?',
      'Name real systems that use consistent hashing.',
    ],
  },
  {
    title: 'Circuit Breaker & Resilience',
    questions: [
      'What is a circuit breaker and why would you use one?',
      'How is a circuit breaker different from a retry mechanism?',
      'How would you decide the failure threshold and cooldown period?',
      'What happens to requests when the circuit is OPEN?',
      'Where have you seen this pattern used in real systems?',
    ],
  },
  {
    title: 'Infrastructure as Code (IaC)',
    questions: [
      'What is Infrastructure as Code and why do teams prefer it over manual console changes?',
      'What is Terraform state, and why does it matter for a team?',
      'What\'s the difference between `plan` and `apply`?',
      'What is "configuration drift" and how does IaC help catch it?',
      'How would you host a static site at global scale with low latency?',
    ],
  },
  {
    title: 'Container Orchestration',
    questions: [
      'What\'s the difference between a Pod and a Deployment in Kubernetes?',
      'How does a Kubernetes Service load-balance traffic?',
      'What happens internally when a pod crashes?',
      'What\'s the difference between a ConfigMap and a Secret?',
      'How would you achieve a zero-downtime deployment in Kubernetes?',
    ],
  },
  {
    title: 'Async Processing & Message Queues',
    questions: [
      'How would you design a system where a user action triggers a slow downstream process?',
      'What\'s the difference between a message queue and a pub-sub system?',
      'How do you handle a message that keeps failing to process?',
      'How would you scale this system if order volume grew 100x?',
      'Why not just use a background thread in your API process instead of a separate queue?',
    ],
  },
  {
    title: 'Data Partitioning & Sharding',
    questions: [
      'How would you design a distributed cache that can scale horizontally?',
      'What\'s the problem with hash(key) % N for sharding?',
      'Why do we need virtual nodes in consistent hashing?',
      'How does consistent hashing help with a hot key or hot server problem?',
      'Where have you seen consistent hashing used in real systems?',
    ],
  },
  {
    title: 'Distributed Concurrency',
    questions: [
      'Why can\'t a simple in-memory lock (e.g., threading.Lock) prevent double-booking across multiple servers?',
      'What happens if the process holding a distributed lock crashes before releasing it?',
      'Why check a token before deleting the lock key in Redis instead of just deleting it?',
      'What is the Redlock algorithm and why use multiple Redis nodes?',
      'What alternatives exist to Redis for distributed locking, and what are their trade-offs?',
    ],
  },
  {
    title: 'Deployment Strategy',
    questions: [
      'What\'s the difference between blue-green and canary deployments?',
      'How do you handle database schema changes during a blue-green deploy?',
      'How does Nginx achieve a zero-downtime reload?',
      'What metrics would you watch to decide if a deploy is safe?',
      'How would this scale beyond one server?',
    ],
  },
  {
    title: 'Elastic Capacity',
    questions: [
      'How does Kubernetes\' HPA decide when to scale?',
      'What\'s the difference between horizontal and vertical scaling, and when would you pick one over the other?',
      'Your autoscaler is thrashing — constantly scaling up and down every minute. Why, and how do you fix it?',
      'CPU-based autoscaling didn\'t help during a real incident — why might that happen?',
      'How would you avoid scaling up faster than your database can handle new connections?',
    ],
  },
  {
    title: 'Observability & Tracing',
    questions: [
      'What\'s the difference between logs, metrics, and traces?',
      'How does trace context get passed from one microservice to another over HTTP?',
      'What is a span, and what is the relationship between a span and a trace?',
      'How would you use tracing to find the cause of intermittent slowness?',
      'At scale, you can\'t trace every single request — how do you handle that?',
    ],
  },
  {
    title: 'Distributed Transactions & Sagas',
    questions: [
      'What problem does the Saga pattern solve, and why can\'t you use ACID transactions?',
      'What\'s the difference between orchestration-based and choreography-based sagas?',
      'What happens if a compensating transaction itself fails?',
      'How does the Saga pattern relate to the CAP theorem?',
      'Why must compensating actions be idempotent?',
    ],
  },
  {
    title: 'Caching Strategies',
    questions: [
      'How would you design a caching layer for a read-heavy API?',
      'What\'s the difference between cache-aside, read-through, and write-through caching?',
      'How do you handle stale data in a cache?',
      'What is a cache stampede and how do you prevent it?',
      'When would you NOT use a cache?',
    ],
  },
  {
    title: 'Resiliency Patterns',
    questions: [
      'What is the Bulkhead pattern and where does the name come from?',
      'How is Bulkhead different from Circuit Breaker?',
      'How would you implement bulkheading in an async language like Node.js?',
      'What are the downsides of bulkheading?',
      'How do you decide how big each bulkhead\'s resource pool should be?',
    ],
  },
  {
    title: 'Microservice Communication',
    questions: [
      'When would you choose gRPC over REST for microservices?',
      'What is Protocol Buffers and why is it more efficient than JSON?',
      'What are the four types of gRPC communication patterns?',
      'How do you handle backward compatibility when a proto schema changes?',
      'How would you secure service-to-service gRPC calls in production?',
    ],
  },
  {
    title: 'Idempotency & API Safety',
    questions: [
      'How would you make a payment API safe against duplicate requests from retries?',
      'What\'s the difference between idempotency and retrying with exponential backoff?',
      'How do you handle two identical requests arriving at the exact same time?',
      'Why not just use the database\'s primary key / unique constraint instead of Redis?',
      'Does this approach work across multiple servers behind a load balancer?',
    ],
  },
  {
    title: 'Database Replication & Scaling',
    questions: [
      'How would you scale a database that\'s getting too many read queries?',
      'What\'s the difference between synchronous and asynchronous replication?',
      'What happens if a user writes data and then immediately reads it back, and the read goes to a lagging replica?',
      'What is the CAP theorem, and where does a primary-replica setup fall on it?',
      'How would you promote a replica to primary if the primary dies?',
    ],
  },
];

// ─── Page ─────────────────────────────────────────────────────────────────────
export default function SystemDesign() {
  return (
    <div className="space-y-16">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold mb-2">System Design</h1>
          <p className="text-gray-600 dark:text-gray-400 max-w-3xl">
            {caseStudies.length} hands-on system design builds — each demonstrates a core architectural pattern
            with working code, not just diagrams. Click any case study for the source, or drill the interview
            questions below.
          </p>
        </div>
        <Link
          to={course.basePath}
          className="shrink-0 self-start px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white hover:bg-blue-700"
        >
          Open the book course
        </Link>
      </div>

      {/* Case Studies */}
      <section className="space-y-6">
        <h2 className="text-xl font-bold">Case Studies</h2>
        <div className="space-y-6">
          {caseStudies.map((cs) => (
            <article
              key={cs.id}
              className="rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden"
            >
              {/* Header bar */}
              <div className="flex flex-wrap items-start justify-between gap-3 p-5 bg-gray-50 dark:bg-gray-800/50">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${patternStyles[cs.pattern] ?? 'bg-gray-100 text-gray-600'}`}>
                      {cs.pattern}
                    </span>
                    <span className="text-xs text-gray-400">{cs.date}</span>
                  </div>
                  <h3 className="text-lg font-semibold">{cs.title}</h3>
                </div>
                <code className="text-xs text-gray-400 dark:text-gray-500 font-mono bg-white dark:bg-gray-900 px-2 py-1 rounded border border-gray-200 dark:border-gray-700">
                  {cs.path}
                </code>
              </div>

              {/* Body */}
              <div className="p-5 space-y-4">
                {/* Problem */}
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-1">The Problem</div>
                  <p className="text-gray-700 dark:text-gray-300 italic">"{cs.problem}"</p>
                </div>

                {/* Architecture */}
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-1">Architecture</div>
                  <p className="text-sm text-gray-600 dark:text-gray-400 font-mono bg-gray-50 dark:bg-gray-800 rounded p-3 leading-relaxed">
                    {cs.architecture}
                  </p>
                </div>

                {/* Key insight */}
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-1">Key Insight</div>
                  <p className="text-sm text-gray-700 dark:text-gray-300">{cs.keyInsight}</p>
                </div>

                {/* Concepts + Stack */}
                <div className="flex flex-wrap gap-4 pt-2 border-t border-gray-100 dark:border-gray-800">
                  <div className="flex flex-wrap gap-1.5">
                    {cs.concepts.map((c) => (
                      <span key={c} className="px-2 py-0.5 text-xs rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400">
                        {c}
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5 ml-auto">
                    {cs.stack.map((t) => (
                      <span key={t} className="px-2 py-0.5 text-xs rounded border border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Interview Questions by Topic */}
      <section className="space-y-6">
        <h2 className="text-xl font-bold">Interview Questions by Pattern</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          {interviewTopics.map((topic) => (
            <div
              key={topic.title}
              className="p-5 rounded-xl border border-gray-200 dark:border-gray-800"
            >
              <h3 className="font-semibold mb-3">{topic.title}</h3>
              <ul className="space-y-2">
                {topic.questions.map((q) => (
                  <li key={q} className="flex gap-2 text-sm text-gray-600 dark:text-gray-400">
                    <span className="text-gray-300 dark:text-gray-600 shrink-0 mt-0.5">→</span>
                    <span>{q}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="text-sm text-gray-500 dark:text-gray-500">
          Full Q&A answers →{' '}
          <Link to="/interview" className="underline hover:text-gray-900 dark:hover:text-white">
            Interview Prep page
          </Link>
        </p>
      </section>

    </div>
  );
}
