export type QACategory = 'JavaScript' | 'Python' | 'System Design' | 'React & Angular' | 'Vue' | 'DSA';

export interface QA {
  id: string;
  category: QACategory;
  question: string;
  answer: string;
  tags: string[];
}

export const qas: QA[] = [
  // ── JavaScript ───────────────────────────────────────────────────────────────
  {
    id: 'js-1',
    category: 'JavaScript',
    question: 'Explain how JavaScript handles asynchronous operations despite being single-threaded.',
    answer: `JS uses an Event Loop concurrency model. The V8 engine has a single Call Stack. When an async operation (like \`fetch\` or \`setTimeout\`) is called, it's offloaded to the Web APIs (browser) or libuv (Node). Once complete, the callback is pushed to a queue.

There are two queues:
- **Microtask Queue** (Promises, \`queueMicrotask\`, \`process.nextTick\`) — emptied completely before each macrotask
- **Macrotask Queue** (\`setTimeout\`, I/O, UI rendering) — one task processed per loop iteration

When the Call Stack is empty, the Event Loop empties the *entire* Microtask queue first, then executes exactly *one* Macrotask, and repeats.

⚠️ **Follow-up trap:** If a microtask continually schedules new microtasks, it creates an infinite loop — the browser freezes because the macrotask queue (and rendering) never gets a turn.`,
    tags: ['Event Loop', 'Microtasks', 'Concurrency'],
  },
  {
    id: 'js-2',
    category: 'JavaScript',
    question: 'What is a closure, and what are its practical use cases and risks?',
    answer: `A closure is formed when a function retains access to its lexical scope, even when executed outside its original scope. In V8, when a function references an outer variable, that variable moves from the **stack to the heap** to persist.

**Practical uses:**
- Data privacy (emulating private methods before ES2022 private fields)
- Currying and partial application
- Memoization caches

**Main risk — memory leaks:** If the closure is attached to a long-lived object (like a DOM event listener or a global cache) and holds a reference to a large object, that large object cannot be garbage collected. Use \`WeakMap\` for object metadata to avoid this.`,
    tags: ['Closures', 'Memory', 'GC'],
  },
  {
    id: 'js-3',
    category: 'JavaScript',
    question: 'How does prototypal inheritance differ from classical inheritance?',
    answer: `Classical inheritance defines classes as blueprints — instances are *copies* of those blueprints.

Prototypal inheritance (which JS uses) is about **live object linkage**. Objects inherit directly from other objects via the hidden \`[[Prototype]]\` property. When you access a property, the engine traverses this prototype chain. If the prototype is mutated dynamically, all linked objects immediately reflect the change.

ES6 \`class\` syntax is just syntactic sugar over this prototype chain linkage — there is no separate class system under the hood.`,
    tags: ['Prototypes', 'Inheritance', 'OOP'],
  },
  {
    id: 'js-4',
    category: 'JavaScript',
    question: 'How does V8 manage memory, and how do memory leaks occur in modern JavaScript?',
    answer: `V8 uses a **generational Garbage Collector** based on Mark-and-Sweep:
- **Young Generation** (Scavenger GC) — short-lived objects, fast minor collections
- **Old Generation** (Mark-Sweep-Compact) — long-lived objects, slower major collections

Modern GC handles circular references correctly, but leaks still happen via:
1. **Forgotten DOM references** — JS variable holds a removed DOM node
2. **Uncleared event listeners or \`setInterval\`s**
3. **Large objects trapped in closures**
4. **Unbounded caches** — Maps/Sets that grow forever

**Senior-level pattern:** Use \`WeakMap\` or \`WeakSet\` to attach metadata to objects without preventing their GC.`,
    tags: ['GC', 'Memory Leaks', 'V8', 'WeakMap'],
  },
  {
    id: 'js-5',
    category: 'JavaScript',
    question: 'Explain `this` binding — how does it differ between arrow functions and regular functions?',
    answer: `In a **regular function**, \`this\` is determined by the call site:
- \`obj.method()\` → \`this\` = \`obj\`
- \`func()\` → \`this\` = global object (or \`undefined\` in strict mode)
- \`new Func()\` → \`this\` = new instance
- \`func.call(ctx)\` → \`this\` = \`ctx\`

**Arrow functions** do NOT have their own \`this\`. They lexically capture \`this\` from their enclosing context at definition time. You cannot override an arrow function's \`this\` with \`bind\`, \`call\`, or \`apply\`.

This makes arrow functions the right choice for callbacks inside class methods, and wrong choice for object methods where you need \`this\` to refer to the object.`,
    tags: ['this', 'Arrow Functions', 'bind/call/apply'],
  },
  {
    id: 'js-6',
    category: 'JavaScript',
    question: 'What are the architectural differences between ESM and CommonJS?',
    answer: `**CommonJS (\`require\`/\`module.exports\`):**
- Synchronous and dynamic — resolved at runtime
- Modules can be conditionally required (\`if (condition) require(...))\`)
- Static analysis is hard → tree-shaking is impossible
- Designed for Node.js where all files are local

**ES Modules (\`import\`/\`export\`):**
- Asynchronous and **static** — the engine builds the full dependency graph and parses before executing
- Import paths must be static literals
- Enables tree-shaking (dead code elimination) in bundlers like Vite/webpack
- Supports Top-Level Await
- Node runs ESM in strict mode by default

The static nature of ESM is what makes modern bundling and optimization possible.`,
    tags: ['ESM', 'CommonJS', 'Modules', 'Tree-shaking'],
  },

  // ── System Design ─────────────────────────────────────────────────────────
  {
    id: 'sd-1',
    category: 'System Design',
    question: 'How would you design a rate limiter for a public API?',
    answer: `Three main algorithms, each with different trade-offs:

1. **Token Bucket** — A bucket holds N tokens, refilling at a fixed rate. Each request costs 1 token. Allows short bursts while enforcing an average rate. Used by AWS, Stripe. ✅ **My recommendation for most APIs.**

2. **Fixed Window Counter** — Count requests per fixed time window. Simplest, but has a burst problem at window boundaries: a user can make 2× the limit in 2 seconds by firing at 11:59:59 and 12:00:01.

3. **Sliding Window Log** — Store timestamps of every request. Most accurate, but expensive (stores every timestamp).

**Implementation:** Use Redis with a Lua script for atomic check-and-decrement. Key by user ID or IP. Return \`429\` with \`Retry-After\`, \`X-RateLimit-Remaining\`, and \`X-RateLimit-Reset\` headers.`,
    tags: ['Rate Limiting', 'Token Bucket', 'Redis', 'HTTP 429'],
  },
  {
    id: 'sd-2',
    category: 'System Design',
    question: 'Why use Redis instead of in-memory storage for rate limiting?',
    answer: `In production, API servers are **horizontally scaled** behind a load balancer. An in-memory counter on Server 1 knows nothing about requests hitting Server 2. Each server would allow its own full quota, defeating the purpose entirely.

Redis is a shared, fast, in-memory store all servers can read/write to. It also survives individual server restarts.

**The trade-off:** Every request now has a network hop (~0.1ms on a LAN) to Redis. This is negligible compared to actual API processing time.

**Redis HA:** In production, use Redis Sentinel (automatic failover) or Redis Cluster. If Redis goes down, you choose: fail-open (allow all traffic) or fail-closed (block all traffic) depending on your protection requirements.`,
    tags: ['Redis', 'Distributed State', 'Horizontal Scaling'],
  },
  {
    id: 'sd-3',
    category: 'System Design',
    question: 'How would you scale an API that\'s getting too much traffic for one server?',
    answer: `The standard first step: **horizontal scaling behind a load balancer**.

1. Run multiple identical instances of the API (Docker containers)
2. Put a load balancer in front (Nginx, AWS ALB, HAProxy)
3. The load balancer distributes traffic across instances

**Critical precondition — statelessness:** App servers cannot store session data or files in local memory. State must be in shared storage (Redis for sessions, S3 for files). If you can't make the service stateless, you need sticky sessions (anti-pattern) or must redesign.

**Load balancing algorithms:**
- **Round-robin** — blindly alternates. Works well if request durations are uniform.
- **Least-connections** — routes to the instance with fewest active connections. Better for variable-duration requests.`,
    tags: ['Load Balancing', 'Nginx', 'Horizontal Scaling', 'Statelessness'],
  },
  {
    id: 'sd-4',
    category: 'System Design',
    question: 'How would you design a system where a user action triggers a slow downstream process?',
    answer: `Use the **producer-consumer pattern** with a message queue:

1. API endpoint validates the request and publishes a message to RabbitMQ/SQS
2. Returns \`202 Accepted\` immediately (user never waits)
3. A separate **worker** consumes messages and does the slow work asynchronously

**Why not background threads?**
- A thread dies if the process crashes — work is lost permanently
- Can't scale workers independently from the API
- Doesn't survive deploys

**Failure handling:** Retry with exponential backoff (1s, 5s, 30s). After N retries, move to a **Dead-Letter Queue** for inspection instead of silently dropping or looping forever.

**Scaling:** Run more worker instances when queues back up — the API never needs to change.`,
    tags: ['Message Queues', 'RabbitMQ', 'Producer-Consumer', 'DLQ'],
  },
  {
    id: 'sd-5',
    category: 'System Design',
    question: 'Explain serverless computing and when you wouldn\'t choose it.',
    answer: `**Serverless (e.g. AWS Lambda):** You deploy function code, the cloud provider manages everything else — provisioning, scaling, patching, OS. Pay per invocation, not per idle hour.

**Cold starts:** When Lambda hasn't run recently, it spins up a fresh environment. This adds latency (100ms–1s). Mitigations: smaller packages, faster runtimes (Python/Node > JVM), Provisioned Concurrency (pre-warmed instances).

**When NOT to use serverless:**
1. **Steady high traffic** — constant traffic makes per-invocation pricing more expensive than a container running 24/7
2. **Long-running processes** — Lambda max timeout is 15 minutes
3. **Fine-grained runtime control** — need specific kernel, GPU access, or custom system libraries`,
    tags: ['Serverless', 'Lambda', 'Cold Starts', 'Trade-offs'],
  },
  {
    id: 'sd-6',
    category: 'System Design',
    question: 'What is the difference between a message queue and a pub-sub system?',
    answer: `**Message Queue (Point-to-Point):** Each message is consumed by exactly **one** consumer. Multiple workers compete for messages — great for distributing work. RabbitMQ queues and AWS SQS work this way.

**Pub-Sub:** Each message is delivered to **all** subscribers. Great for broadcasting events — e.g., an \`order.created\` event notifies inventory, email, and analytics services simultaneously.

RabbitMQ can do both depending on exchange type:
- \`direct\` / \`topic\` exchanges → queue-like (one consumer)
- \`fanout\` exchange → pub-sub (all consumers)

Kafka is fundamentally log-based pub-sub: all consumers can read all messages, each maintaining their own offset.`,
    tags: ['Message Queue', 'Pub-Sub', 'RabbitMQ', 'Kafka'],
  },
  {
    id: 'sd-7',
    category: 'System Design',
    question: 'Why is consistent hashing better than key % N for a distributed cache?',
    answer: `**Naive modulo (\`hash(key) % N\`)** remaps ~80% of keys when you add or remove a single server. This is because the modulus changes globally — almost every key lands on a different server, causing a cache stampede (every client misses cache simultaneously and hammers the database).

**Consistent hashing** maps both servers and keys onto a circular hash space (0 to 2³²−1). A key is assigned to the first server found clockwise from its hash position. When a server is added/removed, only the keys in the arc between the changed server and its neighbor are affected — roughly **1/N** of keys, not 80%.

**Virtual nodes** solve the uneven distribution problem. With only 4 physical servers, the hash positions might cluster, leaving large gaps. By hashing each server 150 times with suffixes (\`"server-1#0"\`, \`"server-1#1"\`, ...), you scatter 600 points evenly around the ring, giving near-uniform key distribution.

**Real-world usage:** DynamoDB, Cassandra, memcached client libraries, CDN edge routing.`,
    tags: ['Consistent Hashing', 'Virtual Nodes', 'Distributed Cache', 'Sharding'],
  },

  {
    id: 'sd-8',
    category: 'System Design',
    question: 'How is a circuit breaker different from a retry mechanism?',
    answer: `**Retries** assume a failure is transient (e.g., a network blip). They keep trying. But if the downstream service is genuinely overloaded, retrying makes things *worse* by hammering an already-struggling system, causing cascading failures.

A **Circuit Breaker** detects when a service is genuinely struggling (by tracking the failure rate) and **stops trying completely** for a cooldown period (the OPEN state). It fails fast so the caller doesn't waste threads/connections waiting on timeouts.

Once the cooldown expires, it enters a **HALF_OPEN** state, letting exactly *one* request through to test if the service has recovered. If yes, it closes the circuit. If no, it trips open again.`,
    tags: ['Circuit Breaker', 'Resilience', 'Fail Fast', 'Cascading Failures'],
  },
  {
    id: 'sd-9',
    category: 'System Design',
    question: 'What is IDOR and how do you prevent it in a REST API?',
    answer: `**IDOR (Insecure Direct Object Reference)** is an authorization vulnerability where an API relies solely on a user-provided ID to access a resource without checking if the user actually owns that resource.

For example, if User A calls \`DELETE /expenses/42\`, and the backend just runs \`DELETE FROM expenses WHERE id=42\`, User A just deleted User B's expense.

**Prevention:** Never trust the client ID alone. Always combine it with the authenticated session context (e.g., from a JWT). The safe query looks like:
\`DELETE FROM expenses WHERE id=42 AND user_id = <current_user_id_from_token>\`.`,
    tags: ['Security', 'IDOR', 'Authorization', 'OWASP'],
  },

  {
    id: 'sd-10',
    category: 'System Design',
    question: 'What is "configuration drift" and how does Infrastructure as Code (IaC) catch it?',
    answer: `**Configuration drift** happens when real-world infrastructure changes independently of your source code (e.g., an engineer manually clicking a checkbox in the AWS console to fix a fire, but forgetting to update the Terraform code).

This is dangerous because the source of truth is lost, and the next automated deployment might overwrite the manual fix, causing an outage.

**How IaC catches it:** Tools like Terraform maintain a **state file** that maps your code to real resources. When you run \`terraform plan\`, it compares:
1. What you want (your \`.tf\` code)
2. What Terraform last knew about (state file)
3. What actually exists right now (live AWS API)

If the live API differs from your code, the \`plan\` output will flag it as a change waiting to happen. Running \`plan\` continuously in CI acts as a drift-detection alarm.`,
    tags: ['Terraform', 'IaC', 'Configuration Drift', 'State Management'],
  },

  {
    id: 'sd-11',
    category: 'System Design',
    question: 'What happens internally in Kubernetes when a pod crashes?',
    answer: `The core mechanic of Kubernetes is the **reconciliation loop** (or control loop).

1. A controller (like a \`ReplicaSet\` backing a \`Deployment\`) continuously compares the **Desired State** (what you wrote in YAML, e.g., \`replicas: 3\`) against the **Actual State** (what is currently running).
2. When a pod crashes or is deleted, the Actual State drops to 2.
3. The controller sees this mismatch (\`2 < 3\`) and issues commands to the scheduler to spin up a replacement pod to close the gap.

This is fundamentally different from a script that just runs a container once. The loop runs forever, constantly self-healing the cluster.`,
    tags: ['Kubernetes', 'Orchestration', 'Self-Healing', 'Control Loop'],
  },

  {
    id: 'sd-12',
    category: 'System Design',
    question: 'Why use a separate message queue (like RabbitMQ) instead of a background thread in the API process?',
    answer: `While a background thread in the API server is easier to write, it fails in production for three reasons:

1. **Lost Work:** If the API process crashes, is restarted, or scales down during a deploy, all background threads die and the work is lost forever. Queues persist messages to disk.
2. **Backpressure & Scaling:** If the background task is slow (e.g., generating a PDF), 1,000 incoming requests will overwhelm the API server's CPU/memory, taking down the entire web server. With a queue, the API server stays fast, and you can independently scale the consumers (workers) to churn through the backlog.
3. **Failures & Retries:** Queues natively support dead-lettering (moving persistently failing messages to a DLQ for manual inspection) instead of throwing exceptions into the void.`,
    tags: ['Message Queues', 'RabbitMQ', 'Decoupling', 'Background Tasks'],
  },
  {
    id: 'sd-13',
    category: 'System Design',
    question: 'Why do we need virtual nodes in consistent hashing?',
    answer: `Without virtual nodes, a small number of real servers will land at random points on the hash ring, leading to highly uneven arc lengths between them. This means some servers will receive a massive share of the keys while others sit idle.

**The Fix:** Give each physical server multiple "virtual" positions on the ring (e.g., 100 replicas named \`serverA-0\` to \`serverA-99\`).
This smooths out the distribution statistically, similar to how flipping a coin 100 times gets you closer to a 50/50 split than flipping it 3 times.

Virtual nodes also make **heterogeneous clusters** easy: if Server B has twice the RAM of Server A, just give it 200 virtual nodes instead of 100.`,
    tags: ['Consistent Hashing', 'Virtual Nodes', 'Load Balancing', 'Distributed Systems'],
  },
  {
    id: 'sd-14',
    category: 'System Design',
    question: 'Why check a token before deleting a Redis lock key instead of just deleting it?',
    answer: `When using a distributed lock with a TTL (e.g., \`SET lock:resource token NX PX 5000\`), your process might take longer than 5 seconds to finish its work. 

If that happens:
1. Your lock expires.
2. Process B acquires the lock for the same resource.
3. Your process finally finishes its work and calls \`DEL lock:resource\`.

If you just run \`DEL\`, you will delete **Process B's lock**, leaving the resource unprotected. By checking that the value matches your unique token (usually via a Lua script for atomicity) before deleting, you ensure you only release a lock that you still own.`,
    tags: ['Distributed Locking', 'Redis', 'Race Conditions', 'Atomicity'],
  },
  {
    id: 'sd-15',
    category: 'System Design',
    question: 'What\'s the difference between blue-green and canary deployments?',
    answer: `Both achieve zero-downtime deployments, but their risk profiles differ:

- **Blue-Green** is an instant, 100% traffic cutover between two fully provisioned, parallel environments. If something goes wrong, you instantly rollback (switch back to blue).
- **Canary** shifts a small percentage of traffic (e.g., 5%) to the new version while monitoring for errors or latency spikes. If it's stable, you slowly ramp up to 100%.

Canary minimizes the "blast radius" of a bad release since only 5% of users see it, but deployments take much longer. Blue-Green is fast but affects 100% of users immediately if there's a bug.`,
    tags: ['Deployments', 'Blue-Green', 'Canary', 'CI/CD'],
  },
  {
    id: 'sd-16',
    category: 'System Design',
    question: 'How does Kubernetes\' Horizontal Pod Autoscaler (HPA) decide when to scale?',
    answer: `The HPA controller periodically queries the **metrics-server** (usually every 15 seconds) to fetch live CPU and memory usage for all pods in the target Deployment.

It compares the actual usage against the **requested** amount (not the limit). For example, if your pod requests \`100m\` of CPU and the HPA target is \`50%\`, the HPA wants the pod to average \`50m\` usage.

If average usage spikes to \`150m\` (150%), the HPA scales the replicas up to bring the per-pod average back down to 50%. 

**Crucial caveat:** If a pod does not explicitly declare resource \`requests\` in its YAML, the HPA has no denominator to calculate a percentage against, and autoscaling will completely fail to trigger.`,
    tags: ['Kubernetes', 'HPA', 'Autoscaling', 'metrics-server'],
  },
  {
    id: 'sd-17',
    category: 'System Design',
    question: 'What\'s the difference between logs, metrics, and traces?',
    answer: `They are the three pillars of observability, each with a specific role:

1. **Logs:** Discrete events with rich context (\`"User X failed to login due to bad password"\`). Great for deep debugging, but terrible for seeing the big picture.
2. **Metrics:** Aggregated numbers over time (\`"500 errors per second"\`). They are cheap to store and perfect for dashboarding and triggering automated alerts.
3. **Traces:** The causal timeline of a single request across a distributed system. They tell you exactly *where* the time went (\`"The request took 2s total; 1.8s was spent in the Inventory Service's DB"\`).`,
    tags: ['Observability', 'Logs', 'Metrics', 'Traces'],
  },
  {
    id: 'sd-18',
    category: 'System Design',
    question: 'How does trace context get passed from one microservice to another over HTTP?',
    answer: `Through standardized HTTP headers, most commonly the W3C **\`traceparent\`** header.

When Service A calls Service B, the instrumentation library (like OpenTelemetry) intercepts the outbound HTTP request and injects the current \`trace_id\` and the current \`span_id\` into the headers. 

Service B's web framework intercepts the incoming request, reads the \`traceparent\` header, and uses it to start a new "child" span under the same global trace ID. This is called **Context Propagation**.`,
    tags: ['Distributed Tracing', 'traceparent', 'Context Propagation', 'OpenTelemetry'],
  },
  {
    id: 'sd-19',
    category: 'System Design',
    question: 'At scale, you can\'t trace every single request — how do you handle that?',
    answer: `You use **Sampling**, saving only a representative fraction of traces to reduce overhead and storage costs.

1. **Head-based sampling:** A coin is flipped at the very beginning of the request (e.g., 5% chance). That decision is propagated downstream so all services agree to trace or ignore that request. It's cheap, but you might miss rare errors.
2. **Tail-based sampling:** 100% of traces are temporarily buffered in a collector (like Jaeger or an OTEL collector). A decision is made *after* the request finishes — e.g., keep the trace if an error occurred or if it was unusually slow, otherwise discard it. It guarantees you capture the interesting outliers, but requires massive memory/compute in the collector.`,
    tags: ['Distributed Tracing', 'Sampling', 'System Design'],
  },

  // ── React & Angular ───────────────────────────────────────────────────────
  {
    id: 'react-1',
    category: 'React & Angular',
    question: 'What is the difference between debouncing and throttling?',
    answer: `Both rate-limit function execution but trigger differently:

**Debounce** — delays execution until activity *stops* for a period. Timer resets on every new event. Perfect for search-as-you-type (fire API only after the user pauses).

**Throttle** — executes at most once per interval, regardless of how many events fire. Good for scroll/resize handlers where you want periodic updates.

\`\`\`
User types:  r - e - a - c - t - [pause 400ms]
Debounce:    [reset][reset][reset][reset]  → fires ONCE with 'react'
Throttle:    [fire 'r'] ... [fire 'rea'] ... [fire 'react']
\`\`\`

Rule of thumb: debounce for "wait until they stop," throttle for "fire at most X times per second."`,
    tags: ['Debounce', 'Throttle', 'Performance'],
  },
  {
    id: 'react-2',
    category: 'React & Angular',
    question: 'Why use IntersectionObserver instead of a scroll event listener for infinite scroll?',
    answer: `**Scroll listeners** fire on every pixel of scrolling — potentially 60+ times per second. If you read element positions (\`getBoundingClientRect()\`) inside the handler, you force synchronous layout recalculation (layout thrashing), causing jank.

**IntersectionObserver** is browser-optimized and asynchronous:
- Uses internal compositor-level tracking — **zero main thread work** during normal scrolling
- Only fires when a target element's visibility *actually changes*
- Built-in threshold control (fire at 10% visible, 50% visible, etc.)
- Clean cleanup via \`observer.disconnect()\`

The only reason to use a scroll listener is for continuous position data (e.g., parallax). For "has the user reached the bottom?" IntersectionObserver is strictly better.`,
    tags: ['IntersectionObserver', 'Performance', 'Infinite Scroll'],
  },
  {
    id: 'react-3',
    category: 'React & Angular',
    question: 'How do you avoid memory leaks in useEffect?',
    answer: `Always return a **cleanup function** from \`useEffect\`. React calls it before the effect re-runs (on dependency change) and on unmount.

\`\`\`tsx
useEffect(() => {
  const controller = new AbortController();
  fetch(url, { signal: controller.signal }).then(...);
  return () => controller.abort(); // cleanup cancels in-flight request
}, [url]);

useEffect(() => {
  const observer = new IntersectionObserver(callback);
  observer.observe(ref.current);
  return () => observer.disconnect(); // cleanup
}, []);
\`\`\`

Without cleanup: timers, observers, and subscriptions keep running after unmount, referencing stale state or trying to update a destroyed component.

React StrictMode intentionally mounts → unmounts → remounts in development to surface these leaks.`,
    tags: ['useEffect', 'Memory Leaks', 'Cleanup', 'AbortController'],
  },
  {
    id: 'react-4',
    category: 'React & Angular',
    question: 'What is the difference between switchMap, mergeMap, concatMap, and exhaustMap?',
    answer: `All four are RxJS higher-order mapping operators — they handle what happens when a new outer emission arrives while an inner observable is still running:

| Operator | Behavior | Best for |
|----------|----------|----------|
| \`switchMap\` | **Cancels** the previous inner observable | Search-as-you-type (always want latest) |
| \`mergeMap\` | Runs all **concurrently**, no cancellation | Independent parallel requests |
| \`concatMap\` | **Queues** — one at a time in order | Ordered sequential operations |
| \`exhaustMap\` | **Ignores** new emissions while one is active | Form submit (prevent double-submit) |

The \`switchMap\` / \`mergeMap\` distinction is the most common Angular interview trap. Without \`switchMap\` in a search box, you can get a slow old response overwriting a newer correct one — a silent stale-data bug.`,
    tags: ['RxJS', 'switchMap', 'Angular', 'Observables'],
  },
  {
    id: 'react-5',
    category: 'React & Angular',
    question: 'When would you reach for Pinia/Vuex instead of just component state?',
    answer: `Component state (\`ref\`/\`reactive\`) is the right default when state is truly local to one component and its direct children.

Use **Pinia** when:
1. Multiple unrelated components need the same data (e.g., a Kanban board where Column A and Column B both need the cards list)
2. State needs to survive component unmount/remount cycles
3. Mutation logic is complex enough to benefit from centralized, named, testable actions

**Why not prop drilling?** Beyond 2 component levels, prop drilling becomes a maintenance burden. Pinia gives you testable actions, Vue DevTools integration, and TypeScript autocompletion that prop drilling can't match.

**Normalization tip:** Store entities by ID in a flat map (\`cards: { 'c1': {...} }\`), not nested inside parent arrays. Moving a card between columns becomes two cheap array ID operations instead of deep object manipulation.`,
    tags: ['Pinia', 'Vue', 'State Management', 'Normalization'],
  },
  {
    id: 'react-6',
    category: 'React & Angular',
    question: 'What is a memory leak risk with RxJS subscriptions, and how do you avoid it?',
    answer: `If you call \`.subscribe()\` manually without cleanup, the subscription stays active even after the component is destroyed. The callback keeps firing (potentially causing errors or preventing GC).

**Three solutions:**

1. **\`async\` pipe** (best) — Angular auto-subscribes and auto-unsubscribes when the component is destroyed. Cleanest, declarative.
   \`\`\`html
   {{ results$ | async }}
   \`\`\`

2. **\`takeUntilDestroyed()\`** (Angular 16+) — pipes the observable to complete on destroy.
   \`\`\`ts
   this.results$.pipe(takeUntilDestroyed()).subscribe(...)
   \`\`\`

3. **Manual cleanup in \`ngOnDestroy\`:**
   \`\`\`ts
   private sub = Subscription.EMPTY;
   ngOnDestroy() { this.sub.unsubscribe(); }
   \`\`\``,
    tags: ['RxJS', 'Memory Leaks', 'Angular', 'Subscriptions'],
  },
  {
    id: 'react-7',
    category: 'React & Angular',
    question: 'How would you scale a WebSocket chat server to multiple instances?',
    answer: `The core problem: each server instance only knows about its own in-memory connection list. A message received on Server 1 won't reach clients connected to Server 2.

**Solution — Redis pub/sub as a broadcast layer:**

1. When Server 1 receives a message from User A, it publishes to a Redis channel
2. All server instances are subscribed to that channel
3. Each instance receives the published message and broadcasts to their local connected clients

This decouples the message broadcasting from the WebSocket server instances, making horizontal scaling possible without any state synchronization between servers.

**In production:** Use Redis Cluster for the pub/sub layer to avoid a single point of failure on the broadcast mechanism.`,
    tags: ['WebSockets', 'Redis Pub/Sub', 'Scaling', 'Real-time'],
  },
  {
    id: 'react-10',
    category: 'React & Angular',
    question: 'Why must you clean up a WebSocket connection in a React useEffect return function?',
    answer: `If you open a WebSocket connection inside a \`useEffect\` but don't close it in the cleanup return function, the connection stays alive even after the component unmounts.

**Why this is a problem:**
1. **Memory / Resource Leaks:** The browser keeps the socket open, consuming server resources.
2. **Ghost Subscriptions:** If you remount the component (or navigate away and back), a *new* socket is opened. Now you have multiple active connections listening to events, leading to duplicate state updates and UI bugs.
3. **React 18 Strict Mode:** React intentionally mounts, unmounts, and remounts components in development specifically to expose these exact missing-cleanup bugs.

**The Fix:**
\`\`\`ts
useEffect(() => {
  const ws = new WebSocket(url);
  // ... setup ...
  return () => {
    ws.close();
    // also clear any pending reconnect timeouts here!
  };
}, []);
\`\`\``,
    tags: ['React', 'useEffect', 'WebSockets', 'Memory Leaks'],
  },
  {
    id: 'react-11',
    category: 'React & Angular',
    question: 'Why normalize state in a frontend store (like Pinia/Redux) instead of nesting objects?',
    answer: `Normalization means storing entities in a flat dictionary by ID (e.g., \`cards: { 'c1': {...} }\`), and using arrays of IDs to represent relationships (e.g., \`column.cardIds = ['c1', 'c2']\`).

**Why this is better than nesting (\`column.cards = [{...}]\`):**
1. **O(1) Updates:** If you need to edit Card C1, you just update \`state.cards['c1']\`. With nested state, you have to deep-search through all columns to find it.
2. **Moving items is cheap:** In a drag-and-drop board, moving a card between columns just means splicing the ID string out of one array and into another. No deep object manipulation.
3. **No duplicate data:** If a user or label belongs to multiple cards, normalization ensures there is only one source of truth. If you update the label color, it instantly updates everywhere.`,
    tags: ['State Management', 'Pinia', 'Redux', 'Normalization'],
  },
  {
    id: 'react-12',
    category: 'React & Angular',
    question: 'How do you efficiently render a list of 100,000 items without freezing the browser?',
    answer: `By using **DOM Virtualization** (also called windowing). Instead of rendering 100,000 DOM nodes (which crashes the browser), you only render the ~20 items that fit on the user's screen.

**How it works:**
1. Create an outer scrollable container with a fixed height.
2. Inside it, create a "phantom" inner div whose height is set to \`totalItems * itemHeight\`. This tricks the browser into showing a proportionally correct scrollbar.
3. Listen to the \`scroll\` event to track \`scrollTop\`.
4. Calculate which items are visible: \`startIndex = Math.floor(scrollTop / itemHeight)\`.
5. Slice the array of data to only render those items, and absolutely position each one at \`top: index * itemHeight\`.

As the user scrolls, the array slice changes, but the total number of DOM nodes stays constant (e.g. 20).`,
    tags: ['Vue', 'React', 'Virtual Scroll', 'Performance'],
  },
  {
    id: 'react-13',
    category: 'React & Angular',
    question: 'When would you reach for useReducer over useState?',
    answer: `You should use \`useReducer\` when state transitions are complex, interdependent, or involve multiple related values changing together. 

For example, in an undo/redo system (the Memento pattern), you have three intertwined states: \`past\`, \`present\`, and \`future\`. 
When you undo, you must pop from \`past\`, overwrite \`present\`, and push to \`future\` simultaneously. Doing this with three separate \`useState\` setters inside a click handler gets tangled fast. \`useReducer\` centralizes this logic into a single, testable, atomic transition.`,
    tags: ['React', 'useReducer', 'State Management', 'Design Patterns'],
  },
  {
    id: 'react-14',
    category: 'React & Angular',
    question: 'Reactive Forms vs. Template-driven forms in Angular — what\'s the real difference?',
    answer: `**Template-driven forms** are declarative (using \`ngModel\` in HTML) and asynchronous under the hood. They are simpler for small, static forms, but hard to unit test because the form model is created implicitly by Angular's directives.

**Reactive Forms** build an explicit, synchronous form model in TypeScript (\`FormGroup\`, \`FormControl\`). You create the instances in code and bind them to the HTML. 

Reactive forms are much better for:
- **Dynamic forms:** Generating fields based on a JSON schema at runtime.
- **Complex validation:** Validating fields against each other (e.g., password matching).
- **Unit testing:** You can test the form logic synchronously without rendering the DOM.`,
    tags: ['Angular', 'Reactive Forms', 'Architecture', 'Validation'],
  },
  {
    id: 'react-15',
    category: 'React & Angular',
    question: 'What is an HTTP Interceptor in Angular, and what are common real-world use cases?',
    answer: `An **HTTP Interceptor** is a function (or class in older Angular versions) that sits between your app and the \`HttpClient\`. It catches every outgoing request and incoming response.

You use interceptors for cross-cutting concerns that apply globally, rather than repeating code in every service.

**Common use cases:**
- **Authentication:** Automatically attaching a JWT Bearer token to the headers of every request.
- **Loading states:** Toggling a global loading spinner when a request starts, and turning it off when it finishes.
- **Global error handling:** Catching \`401 Unauthorized\` responses to automatically redirect the user to the login page, or logging \`500\` errors to Sentry.
- **Caching:** Intercepting GET requests and returning cached data from memory instead of hitting the network.`,
    tags: ['Angular', 'HttpClient', 'Interceptors', 'Architecture'],
  },
  {
    id: 'react-16',
    category: 'React & Angular',
    question: 'How do you prevent multiple simultaneous refresh-token calls if several API requests fail with 401 at the same time?',
    answer: `If three API calls fail simultaneously with a \`401 Unauthorized\`, you don't want three separate \`refreshToken()\` calls racing each other. 

To solve this, use a shared flag and an RxJS \`Subject\` in your interceptor:
1. When the first 401 hits, check \`isRefreshing\`. If \`false\`, set it to \`true\` and start the API call to refresh the token.
2. If another 401 hits while \`isRefreshing\` is \`true\`, do **not** trigger a new refresh. Instead, queue the request by subscribing to a \`refreshTokenSubject\` using \`filter(token => token !== null)\` and \`take(1)\`.
3. Once the active refresh call completes, update the \`refreshTokenSubject\` with the new token. All queued requests will instantly receive it, attach it to their headers, and retry.
4. Set \`isRefreshing\` back to \`false\`.`,
    tags: ['Angular', 'RxJS', 'Interceptors', 'Authentication'],
  },
  {
    id: 'react-17',
    category: 'React & Angular',
    question: 'What is the difference between an Observable and a Promise?',
    answer: `**Promises** resolve once with a single value, and their execution cannot be cancelled.

**Observables** can emit multiple values over time (a stream). They are "lazy", meaning they don't do any work until something subscribes to them. Crucially, they are **cancellable** — you can unsubscribe at any point to stop receiving data and cancel underlying network requests.`,
    tags: ['Angular', 'RxJS', 'Promises', 'Observables'],
  },
  {
    id: 'react-18',
    category: 'React & Angular',
    question: 'Why is unsubscribing important in Angular, and what patterns prevent leaks?',
    answer: `If a component creates a manual RxJS subscription (e.g., to an infinite stream or an event listener) and doesn't unsubscribe when the component is destroyed, that subscription remains active in memory. This causes memory leaks and bug-inducing double executions if the component is re-created later.

**Best Practices:**
- Use the **\`async\` pipe** (\`obs$ | async\`) in templates. It automatically subscribes and safely unsubscribes on destroy.
- Use the **\`takeUntil(this.destroy$)\` pattern**. You create a Subject that emits in \`ngOnDestroy()\`, and pipe your subscriptions through it to kill them cleanly.`,
    tags: ['Angular', 'RxJS', 'Memory Leaks', 'takeUntil', 'Async Pipe'],
  },
  {
    id: 'react-19',
    category: 'React & Angular',
    question: 'What is the difference between Subject, BehaviorSubject, and ReplaySubject?',
    answer: `- **\`Subject\`**: Has no memory of past values. If you subscribe *after* a value was emitted, you miss it. Useful for simple events (like a click stream).
- **\`BehaviorSubject\`**: Always holds exactly one current value. Any new subscriber immediately receives this "latest" value upon subscribing. Useful for state management (like a user profile object).
- **\`ReplaySubject\`**: Can replay a configurable number of past values to new subscribers. Useful when you want to buffer historical events for late-arriving listeners.`,
    tags: ['Angular', 'RxJS', 'Subject', 'State Management'],
  },
  {
    id: 'react-21',
    category: 'React & Angular',
    question: 'What is a hot vs. cold observable?',
    answer: `- **Cold Observable**: Starts producing values *only* when subscribed to. Each subscriber gets its own independent execution. (e.g., an \`HttpClient\` GET request — it fires a new network request for every subscriber).
- **Hot Observable**: Produces values regardless of whether there are subscribers, and all subscribers share the same stream of data. (e.g., a stream of \`mousemove\` events, or a \`BehaviorSubject\` holding live crypto prices).`,
    tags: ['Angular', 'RxJS', 'Hot vs Cold', 'Observables'],
  },
  {
    id: 'react-22',
    category: 'React & Angular',
    question: 'How is RxJS similar to how message queues work in backend systems?',
    answer: `Both are built around the concept of handling a stream of events asynchronously over time, decoupling the **producer** of events from the **consumer**. 

In backend systems, a service produces messages to a Kafka or SQS queue, and a worker consumer pulls and processes them. In the frontend, the DOM or an API produces events, and RxJS acts as the stream/queue, letting you map, filter, or combine those events before a component consumes them. Both architectures allow systems to remain responsive under heavy asynchronous load.`,
    tags: ['Angular', 'RxJS', 'System Design', 'Event-Driven'],
  },
  {
    id: 'react-23',
    category: 'React & Angular',
    question: 'What is Optimistic UI, and when is it appropriate to use?',
    answer: `Optimistic UI is a pattern where you update the frontend state immediately after a user action, *before* the server has confirmed success. If the server request later fails, you rollback the UI to its previous state.

It makes apps feel instant (like liking a post on Twitter). It is appropriate for low-stakes actions that succeed 99% of the time (likes, toggles). It is **not** appropriate for high-stakes actions like payments or deleting an account, where showing a false success could be disastrous.`,
    tags: ['React', 'Optimistic UI', 'UX', 'Eventual Consistency'],
  },
  {
    id: 'react-24',
    category: 'React & Angular',
    question: 'How do you handle race conditions from rapid repeated optimistic actions?',
    answer: `If a user rapidly clicks "Like" and then "Unlike", two API requests are fired. If the network is flaky, the "Like" response might arrive *after* the "Unlike" response, incorrectly overwriting the final UI state.

You solve this by tracking request IDs or using an **\`AbortController\`**. When a new action is fired, you immediately abort the previous in-flight request so its stale response is completely ignored.`,
    tags: ['React', 'Race Conditions', 'AbortController', 'Networking'],
  },
  {
    id: 'react-25',
    category: 'React & Angular',
    question: 'How does Optimistic UI connect to distributed systems theory?',
    answer: `It is the frontend equivalent of **Eventual Consistency**. 

In distributed backend systems, a write to Node A might take a moment to replicate to Node B. During that window, a read from Node B might return stale data (sacrificing strict consistency for high availability). 
Optimistic UI does the exact same thing: the client shows an unconfirmed state (sacrificing strict consistency) to provide instant perceived speed (high availability/responsiveness), trusting that the server will reconcile shortly.`,
    tags: ['System Design', 'Eventual Consistency', 'Optimistic Updates'],
  },
  {
    id: 'react-26',
    category: 'React & Angular',
    question: 'What is the Compound Component pattern and when would you reach for it?',
    answer: `The Compound Component pattern is an advanced component design pattern where multiple related components (like \`Tabs\`, \`TabList\`, \`Tab\`, \`TabPanel\`) work together to form a cohesive UI, while sharing implicit state behind the scenes via Context.

You reach for it when a component has grown too complex and requires a massive, rigid list of props to control its behavior (e.g. \`<Tabs tabs={[{...}]} onTabClick={...} />\`). Compound components shift the layout power to the consumer via composition, completely eliminating prop drilling.`,
    tags: ['React', 'Compound Components', 'Design Patterns', 'Architecture'],
  },
  {
    id: 'react-27',
    category: 'React & Angular',
    question: 'What are the performance pitfalls of the React Context API, and how do you avoid them?',
    answer: `The biggest pitfall is that **every consumer of a Context re-renders whenever the Context value changes**, even if they only care about a part of that value.

To avoid performance drops:
1. **Split contexts:** Separate state from dispatch (e.g., \`CountContext\` and \`CountDispatchContext\`).
2. **Memoize the provider value:** Use \`useMemo\` on the object you pass to \`value={{...}}\` so it doesn't create a new reference on every parent render.
3. **Use state management libraries:** For high-frequency updates (like mouse positions), avoid Context and use libraries like Zustand or Redux which allow selective subscriptions.`,
    tags: ['React', 'Context API', 'Performance', 'useMemo'],
  },
  {
    id: 'react-28',
    category: 'React & Angular',
    question: 'What is the difference between a controlled and uncontrolled component?',
    answer: `A **controlled component** relies entirely on the parent to manage its state via props (e.g. \`value\` and \`onChange\`). The parent is the single source of truth.

An **uncontrolled component** manages its own internal state using \`useState\` or a \`ref\`, and the parent doesn't need to pass state into it.

A well-designed UI component (like an Accordion) is often uncontrolled by default (it just works when dropped in), but accepts \`value\`/\`onChange\` props to become controlled if the parent *wants* to drive the state.`,
    tags: ['React', 'Controlled Components', 'State Management'],
  },

  // ── Vue ──────────────────────────────────────────────────────────────────
  {
    id: 'vue-1',
    category: 'Vue',
    question: 'What is the difference between a computed property and a method in Vue?',
    answer: `**Computed properties** are cached based on their reactive dependencies. They will only re-evaluate when some reactive data they depend on changes. 

**Methods** re-run their logic every single time the component re-renders, regardless of whether their inputs changed. 

Use \`computed\` for derived state (like filtering a list or calculating a total) to avoid unnecessary recalculations, and use \`methods\` for actions or event handlers (like submitting a form or clicking a button).`,
    tags: ['Vue 3', 'Computed', 'Methods', 'Performance'],
  },
  {
    id: 'vue-2',
    category: 'Vue',
    question: 'Why extract logic into a composable instead of writing it directly in the component?',
    answer: `Composables (Vue 3's version of React Hooks) allow you to extract stateful logic out of a component. 
- **Reusability**: You can share the exact same logic (like mouse tracking, fetching data, or live timers) across multiple components without mixins or higher-order components.
- **Organization**: You can group related code together instead of scattering it across \`data\`, \`methods\`, and \`mounted\` hooks.
- **Testing**: Composables can be imported and tested in isolation without needing to mount a full component.`,
    tags: ['Vue 3', 'Composition API', 'Composables', 'Architecture'],
  },
  {
    id: 'vue-3',
    category: 'Vue',
    question: 'How do you avoid memory leaks with timers or subscriptions in a component?',
    answer: `Always pair a "start" with a "stop". If you call \`setInterval\` or subscribe to a WebSocket in \`onMounted\` (or inside a composable's setup phase), you must explicitly clear it (e.g., \`clearInterval\`) in the \`onUnmounted\` lifecycle hook. 

If you forget, that interval continues running in the background indefinitely even after the user navigates away from the component, wasting memory and CPU (a memory leak).`,
    tags: ['Vue 3', 'Lifecycle', 'Memory Leaks', 'onUnmounted'],
  },
  {
    id: 'vue-4',
    category: 'Vue',
    question: 'How is Vue\'s reactivity system different from React\'s?',
    answer: `**Vue** uses a proxy-based reactive state model. When you read a reactive property in a template or computed property, Vue tracks that dependency. When you mutate the property directly (e.g., \`state.count++\`), Vue precisely updates only the components and DOM nodes that rely on it.

**React** does not track individual property access. State is immutable, so you must explicitly call a setter (e.g., \`setCount(c + 1)\`). By default, React then re-renders the *entire component tree* from that point downwards, relying on a Virtual DOM diff to figure out what changed, which often requires manual memoization (\`useMemo\`, \`React.memo\`) to optimize.`,
    tags: ['Vue 3', 'React', 'Reactivity', 'Virtual DOM'],
  },
  {
    id: 'vue-5',
    category: 'Vue',
    question: 'What\'s the difference between `watch` and `watchEffect` in Vue 3?',
    answer: `**\`watch\`** requires you to explicitly specify the reactive sources you want to observe. It gives you access to both the old and new values. This makes it perfect for cases where you want precise control, like a debounced search field.

**\`watchEffect\`** automatically tracks any reactive dependencies accessed synchronously inside its callback. It's more concise but less explicit, meaning it might re-run on changes you didn't intend to track if you're not careful.`,
    tags: ['Vue 3', 'watch', 'watchEffect', 'Reactivity'],
  },
  {
    id: 'vue-6',
    category: 'Vue',
    question: 'How do you prevent a race condition where multiple async validation calls are in flight?',
    answer: `If a user types quickly, the network response for "ab" might arrive *after* the response for "abc", incorrectly overwriting the fresh UI with stale data.

To fix this, use an **\`AbortController\`**. Store the controller instance, and whenever a new request is triggered, call \`.abort()\` on the previous controller before creating a new one. In your \`catch\` block, ignore errors named \`AbortError\`.`,
    tags: ['Vue 3', 'Async', 'Race Conditions', 'AbortController'],
  },
  {
    id: 'vue-7',
    category: 'Vue',
    question: 'Explain debouncing vs. throttling.',
    answer: `**Debounce**: Waits for a pause in activity before executing. For example, search-as-you-type or form validation shouldn't fire on every keystroke, but only after the user stops typing for 400ms.

**Throttle**: Ensures a function executes at most once per fixed time interval, regardless of activity. For example, tracking scroll position or window resizing shouldn't fire 1000 times a second, but instead at a steady rate of every 100ms.`,
    tags: ['JavaScript', 'Debounce', 'Throttle', 'Performance'],
  },
  {
    id: 'vue-8',
    category: 'Vue',
    question: 'How do Vue composables compare to React hooks? Any gotchas?',
    answer: `Both extract reusable stateful logic into functions. 

The biggest gotcha/difference is that **React hooks must follow the "Rules of Hooks"** (cannot be called conditionally or in loops) because React tracks them by call order on every render. 

**Vue composables** are only called once during the component's \`setup()\` phase. Vue relies on its Proxy-based reactivity system to track changes, so there are no strict rules about call order, making them generally easier to reason about.`,
    tags: ['Vue 3', 'React Hooks', 'Composables', 'Reactivity'],
  },
  {
    id: 'vue-9',
    category: 'Vue',
    question: 'What is the difference between `ref` and `reactive` in Vue 3?',
    answer: `**\`ref\`** can wrap any value type (primitives like strings/numbers, or objects). You must access and mutate its value using \`.value\` in script (though it unwraps automatically in templates).

**\`reactive\`** only works on object types (objects, arrays, Map, Set). You interact with it directly without \`.value\`. 

Rule of thumb: use \`ref\` for most things to be consistent, and \`reactive\` for logically grouped state objects that you always use together.`,
    tags: ['Vue 3', 'ref', 'reactive', 'State'],
  },
  {
    id: 'vue-10',
    category: 'Vue',
    question: 'Explain the stale-while-revalidate (SWR) caching pattern and its trade-offs.',
    answer: `**Stale-while-revalidate** is a caching strategy where you instantly return cached (potentially stale) data to the UI, while simultaneously kicking off a background request to fetch fresh data. Once the fresh data arrives, you silently update the cache and the UI.

**Trade-off:** You prioritize *perceived performance* (instant UI) over perfect accuracy. This is great for a feed or a dashboard, but inappropriate for a checkout page where showing an outdated bank balance or inventory count could lead to user errors.`,
    tags: ['Caching', 'SWR', 'Performance', 'UX'],
  },
  {
    id: 'vue-11',
    category: 'Vue',
    question: 'Why use exponential backoff instead of fixed-interval retries when an API fails?',
    answer: `If a server is overloaded and dropping requests, thousands of clients retrying at the exact same fixed interval (e.g., every 1 second) will create a **Thundering Herd** problem, further overloading the already struggling server.

**Exponential backoff** spreads out the retries (e.g., 500ms, then 1s, then 2s) and usually adds a bit of randomness (jitter). This gives the server breathing room to recover and spreads the retry traffic over time.`,
    tags: ['System Design', 'Exponential Backoff', 'Retries', 'API'],
  },
  {
    id: 'vue-12',
    category: 'Vue',
    question: 'How does Vue\'s reactivity system work under the hood?',
    answer: `Vue 3 uses ES6 **Proxies**. When you wrap an object in \`reactive()\` or \`ref()\`, Vue returns a Proxy.

When a component renders, it reads properties from that Proxy. The Proxy's \`get\` trap records that the component "depends on" this specific property. 
When you mutate the property later, the Proxy's \`set\` trap fires, looks up all the components that depended on it, and triggers them to re-render. This dependency tracking is entirely automatic and highly granular.`,
    tags: ['Vue 3', 'Reactivity', 'Proxies', 'Under the Hood'],
  },
  {
    id: 'vue-13',
    category: 'Vue',
    question: 'Why use a state management library like Pinia instead of just passing props?',
    answer: `Passing props is fine for parent-to-child data. But when state needs to be shared across deeply nested components or distant siblings (e.g., three separate Kanban columns that all need the master card list), you run into **Prop Drilling** — passing data through components that don't need it, just to get it where it belongs.

Pinia extracts that shared state into a global store. Any component can read or write to it directly, acting as a single source of truth. It also gives you Vue DevTools integration to time-travel debug state mutations.`,
    tags: ['Vue 3', 'Pinia', 'State Management', 'Prop Drilling'],
  },
  {
    id: 'vue-14',
    category: 'Vue',
    question: 'How would you optimize a Vue component that renders 10,000 items (like a giant list or Kanban board)?',
    answer: `You should use **DOM Virtualization** (e.g., using a library like \`vue-virtual-scroller\`). 

Instead of generating 10,000 \`<div>\` elements (which will crash or severely lag the browser), virtualization only renders the handful of items currently visible in the viewport, plus a small buffer. As the user scrolls, it recycles the DOM nodes, swapping out the data inside them.`,
    tags: ['Vue 3', 'Performance', 'Virtualization', 'Large Lists'],
  },

  // ── Python ───────────────────────────────────────────────────────────────
  {
    id: 'python-1',
    category: 'Python',
    question: 'Why use exponential backoff instead of retrying immediately upon failure?',
    answer: `When a downstream service (like a database or an external API) fails, it's often because it's **overloaded**. 

If your task queue immediately retries the failed job, you are effectively DDoS-ing an already struggling service, creating a **retry storm**. This can turn a minor slow-down into a full outage.

**Exponential backoff** (e.g., waiting 2s, 4s, 8s, 16s...) spaces out the retries. This gives the downstream system crucial breathing room to recover, while still guaranteeing your task will eventually be processed.`,
    tags: ['Python', 'asyncio', 'Task Queue', 'Resilience', 'Retry Storm'],
  },

  // ── DSA ──────────────────────────────────────────────────────────────────
  {
    id: 'dsa-1',
    category: 'DSA',
    question: 'Walk me through how an LRU Cache works internally.',
    answer: `An LRU Cache combines two data structures to achieve O(1) for both get and put:
- **HashMap** — maps keys to linked list nodes for O(1) lookup
- **Doubly Linked List** — maintains access order (head = MRU, tail = LRU)

**On \`get(key)\`:** Look up the node, move it to the head (mark as recently used), return value.

**On \`put(key, value)\`:** If key exists, update and move to head. If new and at capacity: remove the tail node from both the list AND the dict (this is why we store the key inside the node — needed for O(1) dict deletion), then insert the new node at head.

**Sentinel nodes:** Dummy head and tail nodes so every real node always has valid \`.prev\` and \`.next\` — no null checks needed at boundaries.`,
    tags: ['LRU Cache', 'HashMap + DLL', 'O(1)', 'Sentinel Nodes'],
  },
  {
    id: 'dsa-2',
    category: 'DSA',
    question: 'What is the time complexity of a Trie, and why is it used for autocomplete?',
    answer: `**Time complexity:** O(L) for insert, search, and prefix lookup — where L is the word length, completely independent of how many words are stored.

**Why Trie over a hash set:**
- Hash set gives O(1) exact word lookup but cannot efficiently answer "give me all words starting with 'app'" — you'd scan every word: O(N × L)
- Trie traverses to the 'app' node in O(L), then all completions are the sub-tree below it — only exploring the relevant portion

**Autocomplete implementation:** Walk down to the prefix node, then run DFS from there collecting all words where \`is_end_of_word = True\`.

**At scale (Google-style):** Each Trie node caches the top-K most frequent completions. Avoids running full DFS on massive sub-trees for common short prefixes like "a" or "th".`,
    tags: ['Trie', 'Autocomplete', 'O(L)', 'DFS'],
  },
  {
    id: 'dsa-3',
    category: 'DSA',
    question: 'Explain min-heap insert and extractMin from scratch.',
    answer: `A heap is a complete binary tree stored as a flat array. Index math:
- Parent of index \`i\`: \`(i-1) // 2\`
- Left child: \`2i + 1\`, Right child: \`2i + 2\`

**\`insert(val)\`:** Append to end of array, then **bubble up** — swap with parent while smaller than parent. O(log n).

**\`extractMin()\`:** Save root (the minimum). Move the last element to index 0, shrink the array, then **bubble down** — swap with the *smaller* of the two children until the heap property holds. O(log n).

**Building a heap from scratch:** Inserting N elements one-by-one = O(n log n). But \`heapify\` (sifting down from the middle) = O(n). Why? Half the nodes are leaves (0 swaps), a quarter need 1 swap — the geometric series sums to O(n).`,
    tags: ['Heap', 'Binary Tree', 'Bubble Up/Down', 'O(log n)'],
  },
  {
    id: 'dsa-4',
    category: 'DSA',
    question: 'Walk me through Kahn\'s algorithm for topological sort.',
    answer: `Topological sort orders nodes in a DAG so every edge points from an earlier to a later node. Only possible on a **Directed Acyclic Graph** — cycles make it impossible.

**Kahn's BFS algorithm:**
1. Build adjacency list + compute **in-degree** (incoming edges count) for every node
2. Seed a queue with all nodes whose in-degree = 0 (no prerequisites)
3. While queue not empty: pop a node → add to result → for each neighbor, decrement its in-degree → if it hits 0, enqueue it
4. **Cycle detection:** If result length < total node count, a cycle exists (some nodes were never unblocked)

**Time complexity:** O(V + E) — each vertex and edge processed exactly once.

**Real-world uses:** npm dependency resolution, Make build files, database migration ordering, CI/CD pipeline stage ordering.`,
    tags: ["Kahn's Algorithm", 'Topological Sort', 'DAG', 'Cycle Detection'],
  },
  {
    id: 'dsa-5',
    category: 'DSA',
    question: 'What is Union-Find and why do we need both path compression and union by rank?',
    answer: `**Union-Find (Disjoint Set Union)** answers "are these two elements in the same group?" in near-O(1) time, even as elements are incrementally grouped together. Perfect for online connectivity problems.

**\`find(x)\`:** Follow parent pointers to the root. **With path compression:** re-point every node on the path directly to the root — flattening the tree as a side effect. Future \`find\` calls on those nodes are instant.

**\`union(x, y)\`:** Find both roots. **With union by rank:** attach the smaller tree under the root of the larger one, keeping trees shallow from the start.

**Why both optimizations:**
- Union by rank prevents building tall trees during merges
- Path compression heals existing tall trees lazily during lookups
- Either alone gives O(log n). Together: **O(α(n))** — the inverse Ackermann function, effectively constant for any real input size.`,
    tags: ['Union-Find', 'Path Compression', 'Union by Rank', 'O(α(n))'],
  },
  {
    id: 'dsa-6',
    category: 'DSA',
    question: 'Given a list of meeting intervals, find the minimum number of meeting rooms needed.',
    answer: `**Approach: Greedy + Min-Heap**

1. Sort meetings by **start time** (process in chronological order)
2. Push the end time of the first meeting into a min-heap (heap tracks when rooms free up)
3. For each subsequent meeting:
   - If \`heap.min() <= meeting.start\`: the room that frees up soonest is available → \`extractMin()\` and push new end time (reuse the room)
   - Else: all rooms are occupied → push a new end time (new room needed)
4. **Answer:** final heap size = minimum rooms required

**Why a heap:** We constantly need "which room frees up soonest?" — that's exactly what \`extractMin()\` answers in O(log n), instead of scanning all rooms in O(n).

**Example:** \`[[0,30],[5,10],[15,20]]\` → 2 rooms. Meeting [5,10] overlaps with [0,30] (needs new room). Meeting [15,20] can reuse the room freed at 10.`,
    tags: ['Heap', 'Interval Scheduling', 'Greedy', 'Meeting Rooms II'],
  },
  {
    id: 'react-8',
    category: 'React & Angular',
    question: 'What is Teleport in Vue 3 and when would you use it?',
    answer: `\`<Teleport to="body">\` renders a component's output at a different point in the DOM tree while keeping it logically in its original place in the component tree. The component still receives props, emits events, and participates in the parent's lifecycle normally.

**When to use it:**
- **Modals / dialogs** — a parent with \`overflow: hidden\` or a low \`z-index\` can visually clip or bury nested overlays
- **Tooltips / popovers** — need to escape layout constraints
- **Command palettes** — must render on top of everything regardless of where the trigger lives

**The alternative (hacking z-index everywhere)** leads to z-index wars and brittle CSS. Teleport solves this structurally — the DOM output lives at \`<body>\` level, so no parent can clip it.

**Important:** always pair with \`role="dialog"\`, \`aria-modal="true"\`, focus trapping, and Escape-to-close for accessibility.`,
    tags: ['Vue 3', 'Teleport', 'Modals', 'Accessibility'],
  },
  {
    id: 'react-9',
    category: 'React & Angular',
    question: 'What problem do Angular Signals solve compared to Zone.js and RxJS?',
    answer: `**Zone.js issue:** Zone.js monkey-patches browser APIs (like \`setTimeout\` and DOM events) to trigger change detection across the *entire* component tree whenever anything happens. This is wasteful.

**RxJS issue:** RxJS is built for complex asynchronous streams, but using it for simple synchronous state (like a shopping cart total) requires heavy boilerplate (\`BehaviorSubject\`, \`combineLatest\`, \`| async\`).

**Signals solve both:**
1. **Fine-grained reactivity:** A signal tells Angular exactly what changed and where it's used, allowing Angular to update *only* that specific part of the DOM, skipping the rest of the component tree entirely.
2. **Synchronous simplicity:** Signals provide a much simpler API (\`signal()\`, \`computed()\`, \`effect()\`) for state that doesn't involve complex async events.`,
    tags: ['Angular 18', 'Signals', 'Zone.js', 'Reactivity'],
  },
  {
    id: 'dsa-7',
    category: 'DSA',
    question: "Walk me through Dijkstra's algorithm and why it doesn't work with negative edges.",
    answer: `Dijkstra finds the shortest path from a source to all other nodes in a weighted graph with **non-negative** edge weights.

**Algorithm:**
1. Initialize \`distances[start] = 0\`, all others = ∞
2. Push \`(0, start)\` onto a min-heap
3. Pop the smallest \`(dist, node)\`. If already finalized, skip. Otherwise mark it finalized.
4. For each neighbor: if \`dist + edge_weight < distances[neighbor]\`, update and push \`(new_dist, neighbor)\`
5. Repeat until heap is empty

**Why the greedy choice is safe:** Since all edges are non-negative, once a node has the smallest tentative distance among all unvisited nodes, no future path through a more-expensive node could ever beat it.

**Why negative edges break it:** A negative edge could reduce the cost to an already-finalized node, violating the invariant. Use **Bellman-Ford** (O(VE)) for graphs with negative weights.

**Time complexity:** O((V + E) log V) with a binary heap. O(V²) with a plain array scan — actually faster on very dense graphs where E ≈ V².`,
    tags: ['Dijkstra', 'Shortest Path', 'Min-Heap', 'Greedy Invariant'],
  },
  {
    id: 'dsa-13',
    category: 'DSA',
    question: 'Why doesn\'t plain Dijkstra work for the "Cheapest Flights Within K Stops" problem?',
    answer: `Dijkstra's algorithm is greedy: it finalizes the shortest distance to a node the moment it pops it from the priority queue. 

**The Flaw with Constraints:** Dijkstra assumes that once a node's cost is finalized, no other path to it could ever be better. However, a cheaper overall path might exceed the stop limit (K), while a slightly more expensive path uses fewer stops. Dijkstra has no mechanism to reconsider a node based on the *number of edges* used.

**The Fix:** You must modify the priority queue to sort by \`cost\`, but you must ALSO track \`stops\` in the queue. Alternatively, you can drop Dijkstra entirely and use a level-by-level BFS (Bellman-Ford style relaxation), relaxing all edges up to \`K+1\` times. Each round naturally represents one hop.`,
    tags: ['Dijkstra', 'Bellman-Ford', 'Graph Algorithms', 'LeetCode Variants'],
  },
  {
    id: 'dsa-8',
    category: 'DSA',
    question: 'How do you solve the "Number of Islands" problem and what are the trade-offs between DFS and BFS?',
    answer: `The problem asks to count connected components of \`1\`s (land) in a 2D grid.

**Algorithm:** Iterate over every cell in the grid. Whenever you find an unvisited \`1\`, you've found a new island (increment counter). Then, use a traversal (BFS or DFS) to "sink" the entire island (mark all connected \`1\`s as visited or flip them to \`0\`) so they aren't double-counted later.

**DFS vs BFS Trade-offs:**
- **DFS (Recursive):** Much less code. However, the call stack grows up to O(rows × cols) in the worst case (a grid that is entirely land). On very large grids, this causes a Stack Overflow.
- **BFS (Iterative with Queue):** Slightly more boilerplate. Uses an explicit queue (\`collections.deque\`) which lives on the heap, completely avoiding the Stack Overflow risk, though it still takes O(rows × cols) memory worst-case.

**Time/Space:** O(rows × cols) time (each cell visited a constant number of times) and O(rows × cols) space worst-case.

**Other problems in this pattern:** Flood Fill, Rotting Oranges (multi-source BFS), Surrounded Regions, Max Area of Island.`,
    tags: ['Graph Traversal', 'BFS', 'DFS', 'Flood Fill', '2D Grid'],
  },
  {
    id: 'dsa-9',
    category: 'DSA',
    question: 'How do you find the sliding window maximum in O(N) time instead of O(N*K)?',
    answer: `The naive approach (scanning the window of size K for every step) takes O(N*K) time, which is too slow for large windows.

**The O(N) solution uses a Monotonic Deque (Double-Ended Queue):**
1. We store **indices** in the deque (so we know when they fall out of the window).
2. We maintain a strictly decreasing invariant: the values corresponding to the indices in the deque are always strictly decreasing.
3. For each new element:
   - Pop elements from the **back** of the deque if they are smaller than the new element (they are useless because the new element is both larger and more recent, so the older ones can never be the max again).
   - Push the new element's index to the **back**.
   - Pop the **front** of the deque if its index has fallen out of the current sliding window.
4. The **front** of the deque is always the maximum for the current window.

**Why is it O(N) and not O(N*K)?** Although there's a \`while\` loop inside the \`for\` loop, each element is pushed into the deque at most once and popped at most once over the entire run. Therefore, the total number of deque operations is bounded by 2N, making the amortized time O(1) per element, or O(N) overall.`,
    tags: ['Sliding Window', 'Monotonic Deque', 'Amortized Analysis', 'O(N)'],
  },
  {
    id: 'dsa-10',
    category: 'DSA',
    question: 'How do you reconstruct the actual sequence from an LCS DP table, and how does this relate to git diff?',
    answer: `The Longest Common Subsequence (LCS) DP table \`dp[i][j]\` stores the *length* of the LCS up to index \`i\` in string A and \`j\` in string B.

**To reconstruct the actual sequence:**
Start at the bottom-right of the table (\`dp[m][n]\`) and backtrack:
1. If \`A[i-1] == B[j-1]\`: The characters match! This character is part of the LCS. Move diagonally up-left to \`dp[i-1][j-1]\`.
2. If they don't match: Look at the cell above (\`dp[i-1][j]\`) and the cell to the left (\`dp[i][j-1]\`). Move in the direction of the larger value (tracing the path that gave the maximum length).

**Relation to git diff:**
A diff tool compares *lines*, not characters. By running LCS on lines:
- The matched lines (diagonal moves) are **unchanged** context.
- Moving up (\`i-1\`) means a line existed in A but not in the LCS → it was **removed** (\`-\`).
- Moving left (\`j-1\`) means a line existed in B but not in the LCS → it was **added** (\`+\`).

*(Note: Real \`git diff\` uses Myers' algorithm for better performance and human-readable output, but it solves the exact same fundamental sequence-alignment problem).*`,
    tags: ['Dynamic Programming', 'LCS', 'Backtracking', 'Git Diff'],
  },
  {
    id: 'dsa-11',
    category: 'DSA',
    question: 'Why do we need both Path Compression AND Union by Rank in a Disjoint Set (Union-Find)?',
    answer: `Union-Find is used for fast connectivity queries (e.g. "are these two nodes in the same network?").

The basic implementation of finding a root can degenerate into a linked list O(N) if we get an unlucky sequence of merges. We fix this with two optimizations:

1. **Path Compression (flattens during \`find\`):** Every time we walk up the tree to find the root, we re-point all nodes along the path directly to the root. This keeps the tree flat *after* a lookup.
2. **Union by Rank (balances during \`union\`):** When merging two groups, we always attach the smaller tree under the root of the bigger tree. This keeps the tree shallow *from the start*.

**Why both?** Path compression only fixes the tree when you call \`find\`. If you do N \`union\` operations before doing any \`find\`, you could still build an O(N) chain and blow up the stack on the first \`find\`. Union by rank prevents the chain from ever forming in the first place.

Together, they guarantee that operations run in **O(α(N)) amortized time**, where α is the inverse Ackermann function (which is ≤ 5 for any number in the observable universe, making it effectively O(1)).`,
    tags: ['Union-Find', 'Disjoint Set', 'Path Compression', 'Amortized O(1)'],
  },
  {
    id: 'dsa-12',
    category: 'DSA',
    question: 'How do you design an LFU (Least Frequently Used) Cache in O(1) time?',
    answer: `Unlike LRU which only tracks recency, LFU must track both frequency *and* recency (as a tie-breaker). A single hashmap isn't enough.

**The O(1) Solution requires three HashMaps:**
1. \`key_to_val\`: Maps key → value.
2. \`key_to_freq\`: Maps key → current frequency.
3. \`freq_to_keys\`: Maps frequency → an \`OrderedDict\` of keys that currently have this frequency.
*(We also maintain a \`min_freq\` integer to instantly know which frequency bucket to evict from).*

**Why OrderedDict for \`freq_to_keys\`?**
When multiple keys have the same lowest frequency, we must evict the *least recently used* among them. An \`OrderedDict\` gives us O(1) removal of specific keys (when they are promoted to a higher frequency bucket) AND O(1) popping of the oldest key (for eviction tie-breaking).

**On \`get(key)\` or \`put(key, value)\`:**
We look up the key's current frequency, delete it from \`freq_to_keys[old_freq]\`, and insert it into \`freq_to_keys[new_freq]\`. If the old bucket becomes empty and it was the \`min_freq\`, we increment \`min_freq\`. No scanning or sorting is ever required.`,
    tags: ['LFU Cache', 'OrderedDict', 'O(1) Design', 'Multiple HashMaps'],
  },
  {
    id: 'dsa-14',
    category: 'DSA',
    question: 'Why use a Fenwick Tree instead of a simple prefix-sum array when values change often?',
    answer: `A simple prefix-sum array allows for **O(1) range queries** but requires **O(N) time for point updates**, because updating one element means you must recalculate every prefix sum that comes after it. 

If updates happen frequently, this O(N) cost becomes a massive bottleneck.

**The Fenwick Tree (Binary Indexed Tree)** solves this by storing partial sums using a clever bit-manipulation trick (\`i & -i\`). This drops the update time from O(N) to **O(log N)**, while keeping query time at **O(log N)**. It offers a perfect balance for real-time analytics where both updates and queries happen constantly.`,
    tags: ['Fenwick Tree', 'Prefix Sums', 'O(log N)', 'Bit Manipulation'],
  },
  {
    id: 'dsa-15',
    category: 'DSA',
    question: 'Segment Tree vs. Binary Indexed Tree (Fenwick Tree) — what\'s the trade-off?',
    answer: `Both are O(log N) for point updates and range queries, but they solve slightly different scopes of problems:

**Fenwick Tree (BIT):**
- Much simpler to code and uses less memory (array of size N).
- Very fast constant factors due to bit manipulation.
- **Limitation:** Strictly limited to *invertible* operations (like Sum or XOR) because computing a range query relies on prefix subtraction: \`query(L, R) = query(R) - query(L-1)\`. You can't easily do a Range Max query with a basic BIT.

**Segment Tree:**
- More complex to code and uses more memory (array of size 4N).
- **Advantage:** Highly general-purpose. It computes answers by combining distinct segments rather than subtracting prefixes. This allows it to handle non-invertible operations (Min, Max, GCD).
- **Advantage:** Readily supports *Lazy Propagation* for true O(log N) range updates (updating many elements at once).`,
    tags: ['Segment Tree', 'Fenwick Tree', 'Range Queries', 'Data Structures'],
  },
  {
    id: 'dsa-16',
    category: 'DSA',
    question: 'How do you design a data structure that supports adding numbers and finding the median efficiently?',
    answer: `You can solve this using the **Two-Heaps** pattern to achieve \`O(log N)\` inserts and \`O(1)\` median queries.

1. Maintain a **Max-Heap** to store the lower half of the numbers.
2. Maintain a **Min-Heap** to store the upper half of the numbers.

**Insert logic:**
Always push the new number into the Max-Heap (the lower half). To guarantee that every number in the lower half is truly ≤ every number in the upper half, immediately pop the top of the Max-Heap and push it into the Min-Heap. 

Finally, balance their sizes: if the Min-Heap has more elements than the Max-Heap, pop the Min-Heap and push back to the Max-Heap. This ensures the Max-Heap always has either the exact same number of elements or exactly one more.

**Find Median:**
- If the heaps are equal in size (even total), the median is the average of both tops.
- If the Max-Heap is larger (odd total), the median is simply the top of the Max-Heap.`,
    tags: ['Two-Heaps', 'Median', 'Streaming Data', 'O(log N)'],
  },
  {
    id: 'dsa-17',
    category: 'DSA',
    question: 'Walk me through why the two-pointer approach works for Trapping Rain Water.',
    answer: `The water trapped above any column is determined by the minimum of the highest walls to its left and right. 

In the two-pointer approach, we maintain a \`left_max\` and \`right_max\`. If the wall at the left pointer is shorter than the wall at the right pointer, we know that \`left_max\` is the limiting factor for the left pointer's water capacity. We don't need to know the exact highest wall on the right, just that it's *at least* as tall as our right pointer, which is already taller than our left side.

Thus, we safely calculate the trapped water for the left pointer and move it inward. This invariant guarantees we never miscalculate.`,
    tags: ['Two-Pointer', 'Invariants', 'Greedy', 'O(1) Space'],
  },
  {
    id: 'dsa-18',
    category: 'DSA',
    question: 'What is the brute-force complexity for Trapping Rain Water, and how do you optimize it?',
    answer: `1. **Brute Force (O(n²))**: For every column, manually scan all the way to the left to find the max, and all the way to the right to find the max.
2. **Precomputed Arrays (O(n) time, O(n) space)**: Do one pass left-to-right to build an array of \`left_max\` values, and one pass right-to-left to build an array of \`right_max\` values. Then do a final pass to calculate water.
3. **Two Pointers (O(n) time, O(1) space)**: Instead of storing arrays, just maintain two running max variables from both ends and process whichever side is currently bounded by the smaller max.`,
    tags: ['Algorithm Design', 'Optimization', 'Time/Space Complexity'],
  },
  {
    id: 'dsa-19',
    category: 'DSA',
    question: 'How does Trapping Rain Water relate to Container With Most Water?',
    answer: `Both problems use the inward-moving two-pointer pattern based on height constraints, but they optimize for different things:

- **Container With Most Water** looks for the *single best pair* of walls to maximize area (\`width × min(height)\`).
- **Trapping Rain Water** sums up trapped water *at every single intermediate position*, bounded by the running maximums on each side.`,
    tags: ['Two-Pointer', 'Pattern Recognition', 'Comparisons'],
  },
  {
    id: 'dsa-20',
    category: 'DSA',
    question: 'How would you extend Trapping Rain Water to a 2D grid (Trapping Rain Water II)?',
    answer: `You generalize the two-pointer boundary into a perimeter of cells around the grid using a **Min-Heap (Priority Queue)**.

You start by pushing all boundary cells into the heap. You always pop the cell with the lowest height (just like moving the smaller of the two pointers). For its unvisited neighbors, the water level is constrained by this cell's height. You calculate any trapped water, mark them visited, push them into the heap with their updated effective boundary height, and repeat. This is essentially a specialized BFS (Dijkstra-like) from the outside in.`,
    tags: ['Graphs', 'BFS', 'Min-Heap', '2D Grids'],
  },
  {
    id: 'dsa-21',
    category: 'DSA',
    question: 'Walk me through merging k sorted lists — what is your approach and its time complexity?',
    answer: `1. Initialize a **Min-Heap** of size \`k\`.
2. Push the *first* element from each of the \`k\` lists into the heap. Store it as a tuple: \`(value, list_index, element_index)\`.
3. Pop the smallest item from the heap and add it to your output.
4. Using the \`list_index\` and \`element_index\` from the popped item, fetch the *next* element from that specific list and push it into the heap.
5. Repeat until the heap is empty.

**Time Complexity:** \`O(N log k)\`, where \`N\` is the total number of elements across all lists. Each of the \`N\` elements is pushed and popped from a heap of size \`k\` exactly once.`,
    tags: ['K-Way Merge', 'Min-Heap', 'Priority Queue', 'O(N log k)'],
  },
  {
    id: 'dsa-22',
    category: 'DSA',
    question: 'Why use a heap for k sorted lists instead of just concatenating everything and sorting?',
    answer: `Concatenating and sorting ignores the fact that each list is *already sorted*. 

A full re-sort costs **\`O(N log N)\`**. 
The heap approach costs **\`O(N log k)\`**.

When \`k\` is small relative to \`N\` (e.g., merging 5 log files containing a billion lines each), \`O(N log 5)\` is astronomically faster than \`O(N log 1,000,000,000)\`.`,
    tags: ['Time Complexity', 'Optimization', 'Sorting', 'K-Way Merge'],
  },
  {
    id: 'dsa-23',
    category: 'DSA',
    question: 'How would you merge k sorted files if they were too large to fit in memory?',
    answer: `This requires an **External Merge Sort**.

Instead of loading all files into memory, you open file streams for each of the \`k\` files. You read just one line (or a small chunk) from each file into the heap. As you pop the smallest item from the heap and stream it directly to an output file, you read the next single line from that specific input file's stream.

The memory footprint remains completely bounded to \`O(k)\` (just the heap and small stream buffers), allowing you to merge files vastly larger than your available RAM.`,
    tags: ['System Design', 'External Sort', 'Streaming', 'Memory Constraints'],
  },
  {
    id: 'dsa-24',
    category: 'DSA',
    question: 'Where does the k-way merge pattern show up in real distributed systems?',
    answer: `It is foundational to processing ordered data at scale:

1. **Log Aggregation:** Stitching together chronological logs from multiple independent servers.
2. **Databases:** The final step of an external sort, or merging query results from multiple sharded/partitioned database nodes (Scatter-Gather).
3. **Kafka/Event Streams:** A consumer reading ordered events from multiple partitions needs a k-way merge to process them in global chronological order.
4. **Distributed Tracing:** Assembling a single timeline of spans from multiple microservices.`,
    tags: ['System Design', 'Distributed Systems', 'Log Aggregation', 'Kafka'],
  },
  {
    id: 'dsa-25',
    category: 'DSA',
    question: 'Implement a Trie with insert, search, and startsWith methods. What is the time complexity?',
    answer: `**Time Complexity:** \`O(L)\` for all three operations, where \`L\` is the length of the word. This is independent of how many millions of words are stored in the Trie.

**Implementation detail:** Each \`TrieNode\` holds a dictionary of children and an \`isEndOfWord\` boolean flag. When searching, if you exhaust the characters of the target word but \`isEndOfWord\` is false, it means the word is only a prefix of another word, and you must return false.`,
    tags: ['Trie', 'Prefix Tree', 'O(L)', 'Data Structures'],
  },
  {
    id: 'dsa-26',
    category: 'DSA',
    question: 'How does a Trie compare to a Hash Set for storing a dictionary of words?',
    answer: `Both provide **\`O(L)\`** time complexity for looking up a word (where \`L\` is word length). 

**Hash Set advantages:** Simpler to implement, uses less memory (usually), and is built into most languages.
**Trie advantages:** The killer feature is the **\`startsWith(prefix)\`** query. A Hash Set cannot efficiently find all words starting with "app"; it would have to scan every single word in the dictionary. A Trie does this trivially in \`O(prefix_length)\`. Tries also easily support retrieving alphabetical ordering.`,
    tags: ['Trie', 'Hash Set', 'Comparisons', 'Prefix Search'],
  },
  {
    id: 'dsa-27',
    category: 'DSA',
    question: 'How would you design an autocomplete feature for a search engine with millions of queries?',
    answer: `A basic Trie works, but at scale you need:

1. **Ranking:** Nodes must store frequency or weight, so \`getSuggestions\` sorts by popularity, not just alphabetically.
2. **Caching:** Cache the top 10 results for very common prefixes (like "how", "what") in Redis or memory, bypassing the Trie traversal entirely.
3. **Offline processing:** Don't update the Trie in real time. Process search logs asynchronously in a MapReduce pipeline and periodically swap out a new, read-only Trie on the frontend servers.
4. **Sharding:** If the Trie is too large for one machine, shard it by the first character (e.g., Server A holds prefixes a-m, Server B holds n-z).`,
    tags: ['System Design', 'Autocomplete', 'Trie', 'Scaling'],
  },
  {
    id: 'dsa-28',
    category: 'DSA',
    question: 'What is the space complexity tradeoff of a Trie, and how do you optimize it?',
    answer: `A standard Trie can be extremely memory-hungry due to the overhead of node objects and pointer dictionaries for *every single character*. A long, unbranched word like "hippopotamus" creates 12 separate nodes.

To optimize this, you use a **Compressed Trie (or Radix Tree)**. In a Radix Tree, any node with only one child is merged with its child. So the entire suffix "ippopotamus" would be stored in a single node, massively reducing memory overhead.`,
    tags: ['Trie', 'Space Complexity', 'Radix Tree', 'Optimization'],
  },
  {
    id: 'dsa-29',
    category: 'DSA',
    question: 'What is a monotonic stack, and what signals in a problem suggest you should use one?',
    answer: `A monotonic stack is a stack kept in strictly increasing or strictly decreasing order by popping elements that violate the order before pushing.

**Signals to use it:** "Next greater element", "next smaller element", "span", "how far can I see before something blocks my view", or any problem where you need to track a bounding constraint backwards or forwards over an array.`,
    tags: ['DSA', 'Monotonic Stack', 'Patterns', 'Next Greater'],
  },
  {
    id: 'dsa-30',
    category: 'DSA',
    question: 'The stock span algorithm uses a nested while loop inside a for loop. Why is it O(n) and not O(n^2)?',
    answer: `This is a classic example of **amortized analysis**.

Even though there's a \`while\` loop inside the \`for\` loop, every element is pushed onto the stack exactly once and popped at most once across the *entire* execution of the program. Therefore, the total number of push and pop operations is bounded by \`2n\`. 
Individual days might trigger an expensive \`while\` loop, but the total work across all days averages out to \`O(1)\` per day, making the overall algorithm \`O(n)\`.`,
    tags: ['DSA', 'Amortized Analysis', 'Time Complexity', 'O(n)'],
  },
  {
    id: 'dsa-31',
    category: 'DSA',
    question: 'How would you adapt the monotonic stack to solve "Largest Rectangle in Histogram"?',
    answer: `You keep a stack of indices, strictly ensuring the heights corresponding to those indices are in increasing order. 

When you encounter a new bar that is shorter than the top of the stack (violating the order), you pop the top index. The popped height is the height of your rectangle. The width is the difference between your current index and the *new* top of the stack. You multiply them to get the area, and repeat until the order is restored.`,
    tags: ['DSA', 'Monotonic Stack', 'Largest Rectangle', 'Algorithms'],
  },
  {
    id: 'dsa-32',
    category: 'DSA',
    question: 'When do you reach for a monotonic stack versus a monotonic deque (like in Sliding Window Maximum)?',
    answer: `Use a **stack** when you only ever look backwards (or forwards) from the current element with no expiration from the "front" (e.g., spans, next-greater problems).

Use a **deque** when you are processing a moving *window* of fixed size, because elements need to expire and be removed from the front of the queue as the window slides forward.`,
    tags: ['DSA', 'Monotonic Stack', 'Deque', 'Sliding Window'],
  },
  {
    id: 'dsa-34',
    category: 'DSA',
    question: 'What other problems use this same next-greater-element pattern?',
    answer: `The next-greater-element pattern shows up constantly. Beyond Daily Temperatures, it's the core engine for:
- **Stock Span Problem:** How many consecutive previous days had a price <= today?
- **Trapping Rain Water:** Finding the bounding walls on either side.
- **Largest Rectangle in Histogram:** Finding the next smaller bar to the left and right.
- **Remove K Digits:** Building the smallest possible number by popping larger digits when a smaller one appears.`,
    tags: ['DSA', 'Monotonic Stack', 'Next Greater Element', 'Patterns'],
  },
  {
    id: 'dsa-35',
    category: 'DSA',
    question: 'How would you adapt a monotonic stack for a circular array (e.g. Next Greater Element II)?',
    answer: `Instead of duplicating the array in memory, you conceptually loop through it twice using the modulo operator (\`i % n\`). 

You run your standard monotonic stack \`for\` loop from \`0\` to \`2n - 1\`. This allows elements near the end of the array to "wrap around" and see elements at the beginning, perfectly simulating a circular array in O(1) extra space.`,
    tags: ['DSA', 'Monotonic Stack', 'Circular Array', 'Modulo'],
  },
  {
    id: 'dsa-36',
    category: 'DSA',
    question: 'How do you convince an interviewer that your clever O(n) solution is actually correct?',
    answer: `Write a naive, brute-force \`O(n^2)\` reference solution (an **oracle**). Then, write a small test harness that generates randomized inputs and asserts that the fast \`O(n)\` solution perfectly matches the naive oracle's output.

This proves correctness through **property-based testing**, catching tricky off-by-one errors that small hardcoded examples usually miss.`,
    tags: ['DSA', 'Testing', 'Oracle', 'Property Testing'],
  },
  // ── Idempotency & API Safety (Oct 3) ──────────────────────────────────────────
  {
    id: 'sd-19-b',
    category: 'System Design',
    question: 'How would you make a payment API safe against duplicate requests from retries?',
    answer: `Use the **Idempotency Key** pattern. The client generates a unique key (UUID) before sending the request and includes it in an \`Idempotency-Key\` header. The server:

1. Checks if the key already exists in a shared store (Redis/DB).
2. If it exists, returns the **stored response** — no business logic runs.
3. If it doesn't exist, processes the payment, stores the response keyed by the idempotency key, and returns it.

This guarantees **exactly-once semantics** from the server's perspective, even if the client fires the same request 100 times.`,
    tags: ['System Design', 'Idempotency', 'Payment API', 'Exactly-Once'],
  },
  {
    id: 'sd-20',
    category: 'System Design',
    question: 'What is the difference between idempotency and retrying with exponential backoff?',
    answer: `They solve **different sides** of the same reliability problem:

- **Exponential backoff** is the **client's** strategy for *when* to retry a failed request (wait longer between each attempt to avoid overwhelming the server).
- **Idempotency** is the **server's** guarantee that makes retrying *safe* (no matter how many times the same request arrives, the side effect happens exactly once).

You need **both**: backoff controls the retry cadence, idempotency controls what happens when the retry lands. Without idempotency, even perfectly-timed retries can cause double charges.`,
    tags: ['System Design', 'Idempotency', 'Exponential Backoff', 'Retry'],
  },
  {
    id: 'sd-21',
    category: 'System Design',
    question: 'How do you handle two identical requests arriving at the exact same time (race condition in idempotency)?',
    answer: `The naive "check then write" pattern breaks under concurrency — both requests read "key doesn't exist" before either writes.

The fix: use an **atomic claim** operation. In Redis: \`SET idempotency:{key} "processing" NX EX 30\`. The \`NX\` flag means "only set if the key does NOT exist," and Redis executes it atomically. Only one caller wins the race; the loser immediately sees the key exists and either waits for the result or returns a conflict.

The 30s expiry on the "processing" placeholder prevents permanent deadlocks if the winning worker crashes before completing.`,
    tags: ['System Design', 'Race Conditions', 'Redis SET NX', 'Atomicity'],
  },
  {
    id: 'sd-22',
    category: 'System Design',
    question: 'For idempotency, why not just use the database primary key / unique constraint instead of Redis?',
    answer: `You absolutely can, and it's a valid alternative! Insert a row with a \`UNIQUE(idempotency_key)\` constraint, catch the constraint violation on duplicate, and return the stored result.

**Trade-offs:**
- **DB approach:** Durable (survives restarts), transactional (can wrap the charge + key insert in one ACID transaction), simpler stack. But slower due to disk I/O.
- **Redis approach:** Much faster (in-memory), supports atomic \`SET NX EX\` natively, natural TTL support for auto-cleanup. But not durable by default and needs careful replication/persistence config.

In practice, high-throughput payment APIs often use Redis as the fast-path check and write to the DB as the durable record of truth.`,
    tags: ['System Design', 'Redis vs DB', 'Unique Constraints', 'Durability'],
  },
  {
    id: 'sd-23',
    category: 'System Design',
    question: 'Does the idempotency key approach work across multiple API servers behind a load balancer?',
    answer: `Yes — that's the entire reason the key store must be **external and shared** (Redis or a database), not an in-memory Python dict.

If you stored idempotency keys in each server's local memory, Request 1 might hit Server A (which records the key), but the retry might hit Server B (which has never seen it), resulting in a double-charge.

With a shared Redis instance, all API servers check and write to the same store, making the idempotency guarantee hold regardless of which server handles which request.`,
    tags: ['System Design', 'Distributed State', 'Load Balancing', 'Shared Store'],
  },
  // ── Database Replication & Scaling (Oct 4) ──────────────────────────────────
  {
    id: 'sd-24',
    category: 'System Design',
    question: 'How would you scale a database that is getting overwhelmed by read queries?',
    answer: `The standard 3-tiered approach:

1. **Read Replicas (First lever):** Configure streaming replication from the Primary to one or more Standby Replicas. Use a query router to direct \`INSERT\`/\`UPDATE\`/\`DELETE\` to Primary and \`SELECT\` to Replicas.
2. **Connection Pooling:** Use PgBouncer/Pgpool to multiplex hundreds of client connections into a small pool of database processes, preventing connection exhaustion.
3. **Caching Layer:** Place Redis/Memcached in front of the database for hot, repetitive queries with appropriate TTLs and invalidation.

⚠️ **Cost:** Read replicas introduce **replication lag** and eventual consistency — you must design your application to handle stale reads.`,
    tags: ['System Design', 'PostgreSQL', 'Read Replicas', 'Scaling', 'Replication Lag'],
  },
  {
    id: 'sd-25',
    category: 'System Design',
    question: 'What is the difference between synchronous and asynchronous database replication?',
    answer: `It boils down to a trade-off between **durability (RPO)** and **write latency**:

- **Synchronous Replication:** The Primary waits for the replica to acknowledge writing the WAL before sending a commit success to the client.
  - *Pros:* Zero data loss on primary crash (RPO = 0).
  - *Cons:* Write latency is bounded by the slowest replica/network; if the replica fails, primary writes stall.
- **Asynchronous Replication (Default):** The Primary commits locally and streams WAL in the background without waiting for replica confirmation.
  - *Pros:* Minimal write latency; replica downtime does not block writes on Primary.
  - *Cons:* Small replication lag window where un-replicated commits could be lost if Primary abruptly dies.`,
    tags: ['System Design', 'Replication', 'Sync vs Async', 'PostgreSQL', 'WAL'],
  },
  {
    id: 'sd-26',
    category: 'System Design',
    question: 'What is the "read-your-own-writes" problem, and how do you solve it?',
    answer: `**The Problem:** A user writes data (e.g. posts a comment routed to Primary), and the UI immediately reloads/redirects to read data (routed to Replica). Because of asynchronous replication lag, the replica hasn't caught up yet, and the user's new comment appears to have vanished!

**Solutions:**
1. **Session Pinning (RYOW Window):** When a user session executes a write, pin all their subsequent reads to the Primary for a short grace period (e.g. 2–5 seconds) before falling back to replicas.
2. **Causal LSN Tracking:** The write returns the latest WAL Log Sequence Number (LSN). The replica router only serves reads from a replica that has caught up to that LSN.
3. **Force Primary:** Allow endpoints to explicitly declare \`force_primary=True\` for critical user workflows.`,
    tags: ['System Design', 'Read-Your-Own-Writes', 'Causal Consistency', 'Replication Lag'],
  },
  {
    id: 'sd-27',
    category: 'System Design',
    question: 'What is the CAP theorem tradeoff for a primary-replica database during a network partition?',
    answer: `During a network partition between the Primary and Replica:

- **If you choose Availability (AP):** The replica continues serving read queries even though it is disconnected from the Primary. The data may become progressively staler, but the system remains responsive.
- **If you choose Consistency (CP):** The replica refuses to serve reads until it reconnects with the Primary and confirms it has the latest WAL entries. Read availability drops, but stale data is never returned.

Most read-heavy systems choose **Availability** for reads, accepting bounded eventual consistency.`,
    tags: ['System Design', 'CAP Theorem', 'Eventual Consistency', 'Network Partition'],
  },
  {
    id: 'sd-28',
    category: 'System Design',
    question: 'How do you promote a replica to primary if the primary database crashes (failover)?',
    answer: `1. **Detection:** Distributed health checks detect that the Primary is unreachable.
2. **Fencing (STONITH):** Ensure the old Primary is completely isolated or shut down to prevent "split-brain" (where two nodes both believe they are Primary and accept divergent writes).
3. **Standby Catch-up:** Identify the replica with the highest LSN (least data loss).
4. **Promotion:** Issue \`pg_ctl promote\` (or let automated orchestrators like Patroni / Raft trigger it). The replica removes \`standby.signal\` and begins accepting writes.
5. **Traffic Redirection:** Reconfigure DNS, load balancers, or connection poolers (PgBouncer) to route writes to the new Primary.`,
    tags: ['System Design', 'Failover', 'Replica Promotion', 'High Availability', 'Split-Brain'],
  },
  // ── React 19 Optimistic UI (Oct 4) ───────────────────────────────────────────
  {
    id: 'react-14-b',
    category: 'React & Angular',
    question: 'What is Optimistic UI, and when should you NOT use it?',
    answer: `Optimistic UI is an interaction design pattern where the user interface immediately updates to reflect the expected outcome of a mutation *before* the server responds.

**When NOT to use it:**
- **Irreversible high-stakes operations:** Financial transactions, payment submissions, wire transfers, stock purchases.
- **Complex server-side authorization/validation:** Workflows where the server is highly likely to reject the action based on private business rules.
- **Destructive mass actions:** Deleting an entire organization or wiping a database, where false visual confirmation followed by rollback causes severe panic.`,
    tags: ['React', 'Optimistic UI', 'UX', 'System Design'],
  },
  {
    id: 'react-15-b',
    category: 'React & Angular',
    question: 'How do React 19\'s useOptimistic and useTransition hooks work together?',
    answer: `They work as a coordinated pair for non-blocking concurrent mutations:

1. **\`useTransition\`:** Wraps the asynchronous server call inside \`startTransition(async () => ...)\`. This signals React that the state update is non-urgent and interruptible, keeping inputs and animations responsive.
2. **\`useOptimistic\`:** Takes the actual base state and an update reducer. You call the optimistic setter *inside* the \`startTransition\` callback. React immediately displays the optimistic state to the user.
3. When the async action settles, React automatically discards the temporary optimistic overlay and reconciles back to the true server state — providing clean, declarative rollbacks without manual state tracking.`,
    tags: ['React', 'React 19', 'useOptimistic', 'useTransition', 'Concurrency'],
  },
  {
    id: 'react-16-b',
    category: 'React & Angular',
    question: 'How do you test optimistic update and rollback logic effectively?',
    answer: `The key is **testing the failure path explicitly**:

1. **Mock the API to reject on demand:** Configure your API mock/MSW to simulate a 500 error or network drop after a set delay.
2. **Verify optimistic application:** Trigger the mutation and immediately assert that the temporary item exists in the DOM with a "pending" visual state.
3. **Verify rollback & compensation:** Wait for the rejected Promise to settle. Assert that:
   - The optimistic state rolled back or converted to an error state.
   - An inline retry trigger or rollback toast notification is visible.
   - The user's input/context was not permanently destroyed so they can retry.`,
    tags: ['React', 'Testing', 'Rollback', 'MSW', 'Optimistic UI'],
  },
  // ── Sliding Window Algorithms (Oct 7) ────────────────────────────────────────
  {
    id: 'dsa-37',
    category: 'DSA',
    question: 'When should you reach for the sliding window technique in an interview?',
    answer: `The sliding window technique applies whenever a problem specifies:
1. **Contiguous sequence:** A contiguous subarray, substring, or slice (not arbitrary subsets or subsequences).
2. **Optimization / Constraint query:** Finding the longest, shortest, or counting windows that satisfy a specific condition (e.g. at most K distinct elements, sum ≤ K, or containing all required target characters).

Instead of re-evaluating each window from scratch (O(n²)), you maintain running state across adjacent windows, shifting the boundary in amortized O(n) time.`,
    tags: ['DSA', 'Sliding Window', 'Two Pointers', 'Patterns'],
  },
  {
    id: 'dsa-38',
    category: 'DSA',
    question: 'Walk through the time complexity improvement for "longest substring without repeating characters".',
    answer: `**Brute-force baseline (O(n²) or O(n³)):** Tests all O(n²) substring pairs and scans each substring with a set to verify uniqueness (O(n)).

**Sliding Window with Hash Map (O(n)):**
- Maintain pointers \`left\` and \`right\`, and a hash map of \`char -> last_seen_index\`.
- As \`right\` advances, if \`char\` was previously seen at index ≥ \`left\`, we immediately jump \`left = last_seen[char] + 1\`.
- Because \`left\` and \`right\` only move monotonically forward from 0 to n-1, each character is visited at most twice. Total time is strictly O(n) with O(min(n, |Σ|)) space.`,
    tags: ['DSA', 'Sliding Window', 'Time Complexity', 'Amortized Analysis'],
  },
  {
    id: 'dsa-39',
    category: 'DSA',
    question: 'In "minimum window substring", why do you shrink the window *while it is still valid*?',
    answer: `This is the fundamental duality of sliding window problems:

- **For Maximization (e.g., longest substring with ≤ K distinct):** You expand \`right\` to grow the window, and you shrink \`left\` **while the window is invalid** to restore validity.
- **For Minimization (e.g., minimum window substring containing T):** You expand \`right\` until the window becomes valid. Once valid, your goal is to find the **smallest** valid slice! Therefore, you shrink \`left\` **while the window remains valid**, recording the minimum length at each step until dropping one more character breaks validity.`,
    tags: ['DSA', 'Sliding Window', 'Minimum Window Substring', 'Two Pointers'],
  },
  {
    id: 'dsa-40',
    category: 'DSA',
    question: 'What is the difference between a fixed-size and a variable-size sliding window?',
    answer: `1. **Fixed-Size Window:** The window length K is invariant. Both \`left\` and \`right\` slide forward in lockstep (\`left++\`, \`right++\`).
   - *Examples:* Maximum sum subarray of size K, finding all anagrams of string P in S.
2. **Variable-Size Window:** Pointers move independently driven by dynamic state. \`right\` expands greedily until a condition is breached or satisfied; \`left\` contracts conditionally.
   - *Examples:* Longest substring without repeats, shortest subarray with sum ≥ S.`,
    tags: ['DSA', 'Sliding Window', 'Fixed vs Variable'],
  },
  {
    id: 'dsa-41',
    category: 'DSA',
    question: 'How does the sliding window pattern extend to numeric problems like "longest subarray with sum at most K"?',
    answer: `It uses the exact same **shrink-while-invalid** template, replacing character frequencies with an accumulator:

1. Maintain running scalar \`current_sum = 0\`.
2. Expand \`right\` from 0 to n-1: \`current_sum += nums[right]\`.
3. \`while current_sum > k and left <= right:\`
   - \`current_sum -= nums[left]\`
   - \`left += 1\`
4. Update \`max_len = max(max_len, right - left + 1)\`.

⚠️ **Prerequisite:** Elements in \`nums\` must be **non-negative**. If negative numbers exist, the monotonic property breaks (expanding could decrease sum, shrinking could increase sum), and you must use a Prefix Sum + Hash Map / Monotonic Deque approach instead.`,
    tags: ['DSA', 'Sliding Window', 'Subarray Sum', 'Prefix Sum'],
  },

  // ── Oct 8: Connection pool, RBAC guards, N-Queens ────────────────────────────
  {
    id: 'sd-pool-1',
    category: 'System Design',
    question: 'What happens when your database connection pool is exhausted under high traffic?',
    answer: `Requests queue for a free connection. If the queue is unbounded, latency grows without limit and the app looks frozen while threads pile up.

**Measured in a 50-requests-vs-5-slots load test (0.5s queries, 2s acquire timeout):** 5 ran immediately, 20 queued and succeeded, 25 timed out (50% failures, max wait 2.0s).

**Fix:** bounded wait (acquire timeout), a cap on queue length, and clear errors (503 + Retry-After) so callers fail fast instead of hanging.`,
    tags: ['System Design', 'Connection Pool', 'Backpressure', 'Timeouts'],
  },
  {
    id: 'sd-pool-2',
    category: 'System Design',
    question: 'Backpressure vs load shedding: what is the trade-off?',
    answer: `**Backpressure** makes callers wait (queue + timeout): higher success rate for moderate overload, but latency rises and waiting requests hold resources.

**Load shedding** rejects immediately once the wait queue passes a threshold: bounded latency and protected resources, but more requests are refused.

**Same load test with shedding (max 10 waiters):** 35 shed (70% failures) but the average wait dropped from 1.50s to 0.15s and the run finished in 1.5s vs 2.5s. Choose based on whether a slow answer or a fast "no" is worse for the user; shed low-priority traffic first.`,
    tags: ['System Design', 'Load Shedding', 'Backpressure', 'Graceful Degradation'],
  },
  {
    id: 'ng-rbac-1',
    category: 'React & Angular',
    question: 'How do you implement RBAC with Angular route guards and lazy loading, and why is it not enough on its own?',
    answer: `Use functional guards (\`CanActivateFn\` + \`inject()\`) returning \`true\` or a \`UrlTree\` redirect, backed by a signal holding the current user. Pair the admin route with \`loadComponent: () => import(...)\` so the admin chunk is only fetched after the guard passes (the build output shows it as a separate lazy chunk).

**Not enough alone:** guards are UX. Anyone can edit client JS or call the API directly, so the backend must enforce the same permissions. Test guards by running them in an injection context with a mocked/real \`AuthService\` per role and asserting \`true\` vs the redirect \`UrlTree\`.`,
    tags: ['Angular', 'Route Guards', 'RBAC', 'Lazy Loading', 'Signals'],
  },
  {
    id: 'dsa-42',
    category: 'DSA',
    question: 'Explain N-Queens and how backtracking solves it. What is its complexity?',
    answer: `Place one queen per row. For each row try every column; if it does not share a column or diagonal (\`|r1-r2| == |c1-c2|\`) with earlier queens, place it and recurse; if the deeper rows fail, **undo** and try the next column.

Worst case is roughly O(n!) since it is a search over permutations with pruning. For N=8 the trace shows 92 solutions and 2,056 placements/backtracks, so constant-factor pruning matters.`,
    tags: ['DSA', 'Backtracking', 'Recursion', 'N-Queens'],
  },
  {
    id: 'dsa-43',
    category: 'DSA',
    question: 'How do bitmasks speed up N-Queens?',
    answer: `Track attacked columns and both diagonal directions as three integers. Free squares in a row are \`full & ~(cols | d1 | d2)\`, the next candidate is \`free & -free\`, and moving to the next row shifts the diagonal masks (\`d1 << 1\`, \`d2 >> 1\`). Each safety check becomes O(1) instead of an O(n) scan.

**Measured:** N=10 went from 0.98s to 0.02s (about 45x), N=11 from 5.6s to 0.12s. It is still exponential; only the constant factor improves.`,
    tags: ['DSA', 'Bitmask', 'Backtracking', 'Optimization'],
  },

  // ── Oct 9: Outbox, Reactive Forms, LCA ──────────────────────────────────────
  {
    id: 'sd-outbox-1',
    category: 'System Design',
    question: 'How do you reliably publish an event after a database write without losing it on a crash?',
    answer: `A DB commit and a broker publish cannot share one transaction (the **dual-write problem**): crash between them and you lose the event, or publish one for a write that rolled back.

**Transactional outbox:** insert the business row and an \`outbox_events\` row (status PENDING) in the **same transaction**. A separate poller (or CDC such as Debezium) publishes pending rows and marks them PUBLISHED. In the demo, an order and its event survive a restart before any publish happens.`,
    tags: ['System Design', 'Outbox Pattern', 'Dual Write', 'Reliability'],
  },
  {
    id: 'sd-outbox-2',
    category: 'System Design',
    question: 'At-least-once vs exactly-once delivery: what does the outbox guarantee and how do you handle duplicates?',
    answer: `The outbox gives **at-least-once**: if the poller crashes after publishing but before marking the row PUBLISHED, the event is published again. True exactly-once across a network is not realistic.

Make consumers **idempotent** by deduplicating on a stable event id. To scale pollers, claim rows with \`SELECT ... FOR UPDATE SKIP LOCKED\`, index on status, and move events that keep failing to a NEEDS_REVIEW state so one poison message cannot block the queue.`,
    tags: ['System Design', 'Idempotency', 'At-Least-Once', 'Eventual Consistency'],
  },
  {
    id: 'ng-forms-1',
    category: 'React & Angular',
    question: 'How do you build a form whose fields are only known at runtime, and write a validator that spans several fields?',
    answer: `Use Reactive Forms with a \`FormArray\` of \`FormGroup\`s (and nested \`FormArray\`s, e.g. a question with many options), rendered with \`formArrayName\` / \`formGroupName\`. Mutate it only through its API (\`push\`, \`removeAt\`, \`setControl\`) so validity and \`valueChanges\` stay in sync.

A validator is just \`(control) => ValidationErrors | null\`. For rules spanning controls, attach it to the **parent** FormArray/FormGroup (e.g. "choice questions need 2+ non-blank options"). Test it without a DOM by instantiating the component and calling \`addQuestion()\`.`,
    tags: ['Angular', 'Reactive Forms', 'FormArray', 'Custom Validators'],
  },
  {
    id: 'dsa-44',
    category: 'DSA',
    question: 'Walk me through the recursive Lowest Common Ancestor algorithm. What does the return value mean?',
    answer: `For each call: if the node is null return null; if it is one of the targets return it; otherwise recurse into every child. The return value means either "neither target is in my subtree" (null), or "a target (or the LCA) is somewhere below me".

If **two** children return non-null, this node is the split point, so it is the LCA and bubbles up. If only one does, pass that result up unchanged. A node counts as its own ancestor. It assumes both targets exist and costs O(n) per query.`,
    tags: ['DSA', 'Trees', 'Recursion', 'LCA'],
  },
  {
    id: 'dsa-45',
    category: 'DSA',
    question: 'How would you answer thousands of LCA queries on the same tree, and how does a BST differ?',
    answer: `**Many queries on a static tree:** binary lifting. Precompute \`up[k][v]\` (the 2^k-th ancestor) in O(n log n), then each query lifts the deeper node to equal depth and jumps both up together in O(log n). Euler tour + sparse table gives O(1) queries.

**BST:** no need to search both sides. Walk from the root: if both values are smaller go left, if both larger go right, otherwise the current node is the LCA (O(h), O(1) space).`,
    tags: ['DSA', 'LCA', 'Binary Lifting', 'BST'],
  },
  // ── Nov 13: Write-ahead log, Teleport modals, AVL trees ──────────────────────
  {
    id: 'sd-wal-1',
    category: 'System Design',
    question: 'How does a database guarantee it will not lose a write after a crash?',
    answer: `**Log before apply, then \`fsync\`, then acknowledge.** Every change is appended to a write-ahead log and forced to the device *before* the in-memory or on-disk data structures change, and only then is the client told "committed". After a crash the database loads its last checkpoint and replays the log.

"It writes to disk" is not an answer: a plain \`write()\` only reaches the OS page cache. Order matters too. If memory were updated first, a crash between the two steps would leave a state that was never logged and cannot be rebuilt.

In DurableKV (a small WAL store I built) 50 of 50 acknowledged writes survived a hard \`os._exit\` of the writer process.`,
    tags: ['WAL', 'Durability', 'Crash Recovery', 'fsync'],
  },
  {
    id: 'sd-wal-2',
    category: 'System Design',
    question: 'What is the difference between `write()` and `fsync()`?',
    answer: `\`write()\` hands bytes to the OS, which usually keeps them in the **page cache** and flushes later, so they can be lost on power failure or kernel crash. \`fsync()\` does not return until the OS has pushed the data to the storage device, so it is the real durability boundary. Language-level \`flush()\` only moves bytes from the runtime's buffer to the OS, which is not enough either.

The cost is large: in my measurement fsync-per-write ran at about 370 writes/s against about 31,000 without it (roughly 80x on one laptop). That is why real databases use **group commit**: many transactions share one fsync.

Caveats: some disks and drivers acknowledge \`fsync\` early, and a rename is only durable after fsync of the *directory* (on POSIX).`,
    tags: ['fsync', 'Page Cache', 'Group Commit', 'Durability'],
  },
  {
    id: 'sd-wal-3',
    category: 'System Design',
    question: 'Why can replaying the log become a problem, and what is a torn write?',
    answer: `**Unbounded replay:** recovery time grows with the whole history. Fix it with **checkpoints**: periodically write a snapshot (to a temp file, fsync, then atomic rename) and truncate the log up to it. Recovery is then "load snapshot + replay what came after". Every record carries a sequence number, so if the process dies after the rename but before the truncate, replay skips records already inside the snapshot instead of applying them twice.

**Torn write:** the crash leaves half a record at the end of the log. Give each record a checksum and a terminator, replay until the first record that fails, then truncate the damaged tail. Never trust anything after a bad record.`,
    tags: ['Checkpointing', 'Log Compaction', 'Torn Write', 'Checksum'],
  },
  {
    id: 'sd-wal-4',
    category: 'System Design',
    question: 'Where have you seen a write-ahead log in tools you already use?',
    answer: `The same idea shows up everywhere: **PostgreSQL WAL** (also used for replication and point-in-time recovery), **SQLite WAL mode**, **MySQL InnoDB redo log**, **Kafka's** append-only partition log segments (the log *is* the data), **Redis AOF**, and the journal in filesystems like ext4.

A useful follow-up point: because the log is an ordered record of changes, it doubles as the replication stream, which is why replicas and recovery can share one mechanism.`,
    tags: ['WAL', 'PostgreSQL', 'Kafka', 'SQLite'],
  },
  {
    id: 'vue-teleport-1',
    category: 'Vue',
    question: 'What problem does Vue\'s `Teleport` solve, and when would you not need it?',
    answer: `\`Teleport\` renders a component's DOM somewhere else (for example \`#overlay-root\` at the end of \`body\`) while it stays in the same place in the **Vue component tree**, so props, events, provide/inject and reactivity still work.

It fixes CSS problems: a modal inside a parent with \`overflow: hidden\`, \`transform\`, or its own stacking context can be clipped or buried under siblings no matter how high its \`z-index\` is. Teleporting out of that subtree escapes it.

You don't need it when the element doesn't have to escape the parent's layout (tooltips inside a container that is allowed to overflow, inline dropdowns), or when the native \`<dialog>\` top layer is enough. Note that the target must exist when the Teleport mounts.`,
    tags: ['Vue', 'Teleport', 'Stacking Context', 'Modals'],
  },
  {
    id: 'vue-teleport-2',
    category: 'Vue',
    question: 'How can any component in a deeply nested tree open a global modal without prop drilling?',
    answer: `Use a **composable that owns shared reactive state**: a module-level (or \`provide\`d) store holding an *array* of open overlays, exposing \`openModal(component, props)\` and \`closeModal(id)\`. One host component near the root renders the array with \`<component :is="item.component" v-bind="item.props" />\`.

Design points: use an array so stacking works from day one; give each entry a unique id (not an index) so closing one can't affect another after a re-render; wrap component definitions in \`markRaw\`; and expose a factory (\`createOverlay()\`) so tests get isolated state instead of a shared singleton.`,
    tags: ['Vue', 'Composables', 'provide/inject', 'State'],
  },
  {
    id: 'vue-teleport-3',
    category: 'Vue',
    question: 'Why is focus trapping in a modal an accessibility requirement, not a nice-to-have?',
    answer: `Keyboard and screen-reader users navigate by focus order. If Tab can leave an open modal, focus lands on controls hidden behind the backdrop, so they interact with content they cannot see, and the dialog is effectively not modal for them.

A correct implementation: on open, remember \`document.activeElement\` and move focus inside; wrap Tab and Shift+Tab at the first and last focusable element (and pull focus back if it is somehow outside); give the container \`role="dialog"\`, \`aria-modal="true"\` and a label; close on ESC (only the topmost modal); and **restore focus to the opener** on close, if it still exists.

Remaining gap worth naming: the background should also be \`inert\` or \`aria-hidden\`, because a screen reader's virtual cursor can still read it.`,
    tags: ['Accessibility', 'Focus Trap', 'ARIA', 'Modals'],
  },
  {
    id: 'vue-teleport-4',
    category: 'Vue',
    question: 'How do you avoid leaks with manually added event listeners in Vue components?',
    answer: `Pair every \`addEventListener\` in \`onMounted\` with a \`removeEventListener\` using the **same function reference** in \`onBeforeUnmount\`/\`onUnmounted\`. The same goes for timers (\`clearTimeout\`), observers and subscriptions. In Vue 3 you can also use \`watchEffect\`'s cleanup callback, \`onScopeDispose\`, or VueUse helpers that do this for you.

Test it: spy on \`document.addEventListener/removeEventListener\`, unmount, and assert the removal got the same handler. A leaked ESC handler is easy to miss in the UI, but it keeps the whole component alive and fires after the component is gone. For timers, a fake-timer test asserting \`getTimerCount() === 0\` after close catches the same class of bug.`,
    tags: ['Vue', 'Lifecycle', 'Memory Leaks', 'Event Listeners'],
  },
  {
    id: 'dsa-avl-1',
    category: 'DSA',
    question: 'Why is a plain BST not good enough, and what is its worst case?',
    answer: `Operations cost O(h) where h is the tree height. Inserting already-sorted (or adversarial) keys makes every node a right child, so the tree is a **linked list** and h = n, giving O(n) per operation.

In my test, 2000 sorted inserts gave height 2000 for the plain BST and height 11 for the AVL tree (3.7 s vs 0.03 s in a recursive Python implementation). An AVL tree keeps |h(left) - h(right)| ≤ 1 at every node, so h ≤ 1.44 log₂ n and every operation is O(log n) regardless of input order.`,
    tags: ['DSA', 'BST', 'AVL', 'Complexity'],
  },
  {
    id: 'dsa-avl-2',
    category: 'DSA',
    question: 'Walk me through what a right rotation does to the pointers.',
    answer: `Take \`y\` with left child \`x\`, where \`x\` has subtrees \`A\` (left) and \`B\` (right), and \`y\` has right subtree \`C\`:

1. \`x\` becomes the new subtree root.
2. \`y\` becomes \`x\`'s **right** child.
3. \`B\`, which sat between them, is the orphan: it moves to be \`y\`'s **left** child (it is larger than \`x\` and smaller than \`y\`, so BST order is preserved).
4. Recompute \`height\` (and \`size\`) bottom-up: \`y\` first, then \`x\`, then return \`x\` to the caller to re-attach.

A left rotation is the mirror image. Forgetting step 3 or updating heights in the wrong order are the usual bugs.`,
    tags: ['DSA', 'AVL', 'Rotations', 'Pointers'],
  },
  {
    id: 'dsa-avl-3',
    category: 'DSA',
    question: 'How do you decide which of the four rotation cases to apply?',
    answer: `After an insert, walk back up and compute the balance factor (\`height(left) - height(right)\`) at each ancestor. If it leaves [-1, 1], look at the sign at that node **and at its taller child**:

- Left-heavy (> 1) and left child is not right-heavy: **LL**, one right rotation.
- Left-heavy and left child is right-heavy: **LR**, rotate the child left, then the node right.
- Right-heavy (< -1) and right child is not left-heavy: **RR**, one left rotation.
- Right-heavy and right child is left-heavy: **RL**, rotate the child right, then the node left.

A straight line needs one rotation, a zig-zag needs two. Deleting can need rotations at several ancestors, not just one.`,
    tags: ['DSA', 'AVL', 'Balance Factor', 'LL/RR/LR/RL'],
  },
  {
    id: 'dsa-avl-4',
    category: 'DSA',
    question: 'AVL vs red-black tree: when would you pick one over the other?',
    answer: `**AVL** is more strictly balanced (height up to about 1.44 log n), so lookups are slightly faster, but inserts and deletes may rotate more. **Red-black** allows height up to about 2 log n, so lookups are a bit slower, but it needs fewer rotations per update (at most 2 on insert and 3 on delete).

Rule of thumb: read-heavy lookups favour AVL, write-heavy workloads favour red-black. That is why many standard libraries (for example C++ \`std::map\`, Java \`TreeMap\`) use red-black trees. For on-disk or in-memory databases with large nodes, B-trees usually win over both because they minimise cache and disk accesses.`,
    tags: ['DSA', 'AVL', 'Red-Black', 'B-Tree'],
  },
  {
    id: 'dsa-avl-5',
    category: 'DSA',
    question: 'What is the time complexity of `rank()` in a leaderboard tree, and can it be faster?',
    answer: `Finding a player's position with an in-order walk is O(n). Store a **subtree size** in each node (updated with height during rebalancing, including in rotations), and rank becomes O(log n): walk down from the root, and whenever you go right add \`size(left) + 1\` to the running rank. The inverse, \`select(k)\` (who is k-th?), is the same walk the other way. This is an *order-statistic tree*.

Measured on my implementation at 100,000 players: about 6.5 µs with sizes vs about 47 ms for the in-order walk. In production you would usually reach for a Redis sorted set (a skip list plus hash table), which gives the same operations.`,
    tags: ['DSA', 'Order Statistic Tree', 'Leaderboard', 'Redis ZSET'],
  },

  // ── Nov 14-16: load shedding, Suspense, bridges, 2PC, signals store, Floyd-Warshall, graceful shutdown, migrations, median ──
  {
    id: 'sd-shed-1',
    category: 'System Design',
    question: 'How do you protect a service from a traffic spike, and why not just use an unbounded queue?',
    answer: `Layer it: rate limiting at the edge, **load shedding at admission**, circuit breakers for failing dependencies, and autoscaling as the slower backstop.

By Little's Law (items in system = arrival rate x time in system), once arrivals exceed service capacity an unbounded queue and its latency grow without limit. Callers time out while you keep working on requests nobody waits for. Cap the backlog and reject the excess fast with \`503\` + \`Retry-After\`, so well-behaved clients back off instead of hammering harder.

In my ShedGuard test at ~2x sustained overload, high and normal priority were unaffected, 76% of low priority was shed in ~3 ms, and the low requests that were served waited 3x less than with an unbounded queue. In a simultaneous burst, priority did not help: early arrivals fill the slots whatever their class.`,
    tags: ['Load Shedding', 'Backpressure', "Little's Law", 'Retry-After'],
  },
  {
    id: 'sd-shed-2',
    category: 'System Design',
    question: 'Load shedding vs rate limiting vs circuit breaking?',
    answer: `They protect different things. **Rate limiting** caps what one client may send. **Load shedding** protects *this* service's capacity from total load, rejecting by priority when full. A **circuit breaker** stops you wasting resources calling a *dependency* that is already failing.

Deciding what to shed first: priority/business value (payment before "refresh recommendations"), shedding lower classes at lower backlog thresholds so headroom is kept for important traffic. The priority must come from authenticated identity, not a client-supplied header, or every client claims "high".`,
    tags: ['Rate Limiting', 'Circuit Breaker', 'Load Shedding', 'Priority'],
  },
  {
    id: 'react-suspense-1',
    category: 'React & Angular',
    question: 'How does Suspense work under the hood, and what is a fetch waterfall?',
    answer: `A suspending component **throws a promise** from render. React catches it, shows the nearest \`<Suspense fallback>\`, waits for the promise, then renders again. When ready, the component just returns the data. A rejected resource throws the Error instead, which an Error Boundary catches.

A **waterfall** is fetch-on-render: a child only starts fetching after its parent has rendered and received data, so requests run one after another. **Render-as-you-fetch** starts all fetches up front (before rendering children) so they run in parallel. In my Panels test, the same two 1 s requests took 2000 ms nested and 1000 ms when started together.`,
    tags: ['React', 'Suspense', 'Waterfall', 'Render-as-you-fetch'],
  },
  {
    id: 'react-suspense-2',
    category: 'React & Angular',
    question: 'Why must Error Boundaries be class components, and how do you stop one broken widget crashing the page?',
    answer: `React has no hook equivalent of \`getDerivedStateFromError\` / \`componentDidCatch\`, a known and deliberate gap, so boundaries are classes.

Use **granular** boundaries: one Error Boundary around one Suspense boundary per independent region, not one around the whole app. Retry should replace only that widget's resource (a new promise), leaving the others untouched; an immutable resource also means a late response from an old attempt cannot overwrite a newer one. In production use React Query, SWR or Relay instead of hand-rolling, for caching, deduplication and invalidation.`,
    tags: ['Error Boundary', 'Resilient UI', 'React Query'],
  },
  {
    id: 'dsa-bridges-1',
    category: 'DSA',
    question: 'How does Tarjan\'s algorithm find bridges, and what is the difference from articulation points?',
    answer: `Run a DFS tracking \`disc[v]\` (discovery time) and \`low[v]\` (earliest discovery time reachable from v's subtree via tree edges and at most one back edge). After returning from a child, \`low[u] = min(low[u], low[child])\`; a visited non-parent neighbour is a back edge giving \`low[u] = min(low[u], disc[v])\`.

An edge (u, child) is a **bridge** if \`low[child] > disc[u]\`. A non-root node u is an **articulation point** if some child has \`low[child] >= disc[u]\` (with \`>=\`, since reaching u itself is not enough once u is removed). The DFS root is one only if it has two or more DFS children. It is O(V+E); the brute force (remove each edge and recheck connectivity) was 1,242x slower at V=1,600.

Skip the *edge* you arrived by (by edge id), not "the parent vertex": otherwise two parallel links between the same servers are wrongly reported as one bridge.`,
    tags: ['Graphs', 'Tarjan', 'Bridges', 'Articulation Points'],
  },
  {
    id: 'sd-2pc-1',
    category: 'System Design',
    question: 'What is Two-Phase Commit and what is its main weakness?',
    answer: `A coordinator makes independent participants commit or abort atomically. **Phase 1 (prepare):** each participant validates, durably logs "PREPARED", takes a lock and votes. **Decision:** all YES means COMMIT, any NO or timeout means ABORT, and the coordinator logs the decision *before* telling anyone (the commit point). **Phase 2:** it sends the decision; participants apply it and release locks.

The weakness is **blocking**: a participant that voted YES can neither commit (another may have voted NO) nor abort (the coordinator may have decided COMMIT), so if the coordinator dies it waits holding locks. I demonstrated this: a payment to the locked account is refused until the coordinator returns. Participants need a write-ahead log so they remember their promise across a crash and can ask the coordinator what it decided; a coordinator with no logged COMMIT answers ABORT (presumed abort). Mitigations: a replicated coordinator (Raft/Paxos), 3PC, or avoiding 2PC.`,
    tags: ['2PC', 'Distributed Transactions', 'Blocking', 'WAL'],
  },
  {
    id: 'sd-2pc-2',
    category: 'System Design',
    question: '2PC vs the Saga pattern?',
    answer: `2PC is atomic and strongly consistent but blocks while locks are held across services and the coordinator is down. A **Saga** is a sequence of local transactions with a **compensating action** for each step: no cross-service locks, never blocks, but eventually consistent with visible intermediate states, and every step needs a compensation and idempotency.

Pick 2PC for short, strict transactions across a few trusted participants (money movement between databases you own). Pick Saga for long workflows across services that can't share locks (order, payment, shipping).`,
    tags: ['Saga', '2PC', 'Consistency', 'Microservices'],
  },
  {
    id: 'ng-signals-1',
    category: 'React & Angular',
    question: 'How do Signals differ from RxJS for state, and why does immutability matter?',
    answer: `Signals are synchronous and pull-based: reading \`store.remaining()\` always gives the current value and dependencies are tracked automatically. Observables are push-based streams that need subscription and cleanup, so they suit async flows (debounce, retry, websockets). Use signals for state and RxJS for event streams, bridged by \`toSignal\`/\`toObservable\`.

Immutable updates (\`[...todos, x]\`, \`{ ...s, filter }\`) make "did it change?" a reference comparison, keep old snapshots intact (which gives undo/redo for free), and avoid shared-mutable-reference bugs. \`computed\` selectors are memoized: in my tests a derived value was not recomputed after an unrelated state change. Keep effects (persist, log) separate from the pure state updates, and treat persisted data as untrusted input.`,
    tags: ['Angular', 'Signals', 'State Management', 'Immutability'],
  },
  {
    id: 'ng-signals-2',
    category: 'React & Angular',
    question: 'What do you give up by hand-rolling state management instead of NgRx?',
    answer: `Mainly tooling (Redux DevTools, time-travel debugging), the middleware/meta-reducer ecosystem, entity adapters, and a convention new team members already know. A hand-rolled signal store is fine for a small app or one feature. To scale it: split into per-feature stores, inject storage and config through \`InjectionToken\`s (a constructor default argument that DI cannot resolve fails at runtime, which unit tests can miss), and move to NgRx \`signalStore\` when you need the tooling.`,
    tags: ['NgRx', 'Angular', 'Architecture', 'DI'],
  },
  {
    id: 'dsa-fw-1',
    category: 'DSA',
    question: 'Walk through the Floyd-Warshall recurrence. Why is k the outermost loop?',
    answer: `\`D_k[i][j]\` is the shortest i to j path using only nodes \`0..k-1\` as intermediate hops; \`D_k+1[i][j] = min(D_k[i][j], D_k[i][k] + D_k[k][j])\`. Pass k assumes every answer using lower waypoints is already final, which only holds if k is processed outside i and j. With k innermost the chain 2 to 4 to 3 to 0 comes back unreachable, because two waypoints cannot be chained in one sweep (I pinned that with a counterexample found by search).

O(V^3) time, O(V^2) space. Reconstruct paths with a next-hop matrix: when \`dist[i][j]\` improves via k, set \`next[i][j] = next[i][k]\`. A negative cycle shows as \`dist[i][i] < 0\`; every pair that can route through it is unbounded.`,
    tags: ['DP', 'Floyd-Warshall', 'Shortest Path', 'Negative Cycle'],
  },
  {
    id: 'dsa-fw-2',
    category: 'DSA',
    question: 'When would you choose Floyd-Warshall over running Dijkstra from every source?',
    answer: `Choose it for negative edge weights (no negative cycle), very dense graphs, or simple code. Repeated Dijkstra is O(V·E log V) and wins on sparse graphs. In my pure-Python benchmark Dijkstra won 4 of 5 runs, by up to 17x on a sparse 300-node graph, and Floyd-Warshall won only on the densest graph, by 1.4x. Don't expect a large gain from it unless you need negative weights.`,
    tags: ['Floyd-Warshall', 'Dijkstra', 'All-Pairs', 'Complexity'],
  },
  {
    id: 'sd-grace-1',
    category: 'System Design',
    question: 'What happens when Kubernetes terminates a pod, and how do you avoid dropped requests?',
    answer: `The pod is marked Terminating and removed from Service endpoints, and SIGTERM is sent. These happen **concurrently**, so a pod can still receive traffic after being told to stop. After \`terminationGracePeriodSeconds\` (default 30 s) it is SIGKILLed.

Handle SIGTERM by: (1) flipping **readiness to 503 first** (liveness stays 200, since the pod should be drained, not restarted); (2) continuing to serve for a short delay so routers catch up (or use a \`preStop\` sleep); (3) waiting for in-flight requests to reach zero, **bounded** by a max wait so a stuck request cannot block shutdown; (4) closing the listener and exiting. Count requests in middleware with a \`finally\` so errors cannot leave the counter stuck.

Measured: with traffic during SIGTERM the naive server dropped 36 of 69 requests, the graceful one 0 of 60. Raising the grace period alone does not fix it, it only delays the kill. One honest caveat: my simulated load balancer did not show a benefit from the drain delay; its value comes from real endpoint-propagation lag.`,
    tags: ['Kubernetes', 'SIGTERM', 'Graceful Shutdown', 'Readiness'],
  },
  {
    id: 'py-migrate-1',
    category: 'Python',
    question: 'How do you safely add a NOT NULL column to a table with existing rows in production?',
    answer: `Three steps: add the column **nullable** (with a default if the database makes that cheap), **backfill existing rows in batches**, then add the NOT NULL constraint. A single blocking \`ALTER\` can lock or rewrite the table. For huge tables use an online schema-change tool (gh-ost, pt-online-schema-change). Deploy in compatible steps so old and new app versions can both run (expand, migrate, contract).`,
    tags: ['Migrations', 'Schema Change', 'Zero Downtime', 'PostgreSQL'],
  },
  {
    id: 'py-migrate-2',
    category: 'Python',
    question: 'How does a migration tool stay safe when it crashes halfway or two runners start at once?',
    answer: `Run each migration in **one transaction together with its bookkeeping row** (\`schema_migrations\`), so the schema change and the record commit together or not at all (needs transactional DDL: SQLite and Postgres have it, MySQL auto-commits DDL). Take the write lock first (\`BEGIN IMMEDIATE\`, or an advisory lock in Postgres) and re-read what is applied *inside* the lock, so two runners cannot both apply one migration. Also: store a checksum and refuse edits to applied migrations, refuse a stale branch's older-numbered migration, and pre-flight \`down\` so nothing is rolled back if any target lacks a rollback. Run migrations as a single separate deploy step, not on startup in every replica.`,
    tags: ['Migrations', 'Transactions', 'Locking', 'Idempotency'],
  },
  {
    id: 'dsa-median-1',
    category: 'DSA',
    question: 'Find the median of two sorted arrays in O(log(min(m, n))). Why binary search the partition, not the values?',
    answer: `The median is a **split point**: choose \`i\` elements of the smaller array A for the left half, so the larger array B gives \`j = (m+n+1)//2 - i\`. The cut is valid when \`A[i-1] <= B[j]\` and \`B[j-1] <= A[i]\`; if \`A[i-1] > B[j]\` move left, otherwise right. Use \`-inf\`/\`+inf\` sentinels at the edges so empty or lopsided arrays need no special cases. Odd total: \`max(left)\`; even: average of \`max(left)\` and \`min(right)\`.

You search for a cut, not a value, because the two arrays constrain each other through \`j\`. Searching the smaller array keeps \`j\` in range and gives log(min). It generalises to the k-th smallest of two sorted arrays. Merging is better for small inputs or arrays that get merged anyway. One practical trap I measured: validating that both inputs are sorted is itself O(m+n), which made the "fast" call slower than merging until I made validation optional.`,
    tags: ['Binary Search', 'Median', 'Partition', 'Sentinels'],
  },

  // ── Nov 20-23: failover, micro framework, weighted scheduling, LSM, headless table, Prim, mirroring, cursors, matching, secrets, zoneless, Z-algorithm ──
  {
    id: 'sd-failover-1',
    category: 'System Design',
    question: 'How do you fail over between regions without causing split brain?',
    answer: `Detection is guesswork: "unreachable" does not mean "dead". So a failover needs two parts. First, **hysteresis**: promote a standby only after N consecutive failed health checks, so one dropped probe or a flapping link does not trigger it, and pick the standby with the least replication lag. Second, **fencing**: every promotion mints a higher, monotonic token, and the shared resource rejects any write carrying an older one.

Without fencing, a partitioned old primary that is still alive keeps believing it is primary. In my simulation it overwrote a newer balance of 250 with a stale 100. With fencing the store rejected the stale write and the balance stayed 250. Safety is enforced where the data lives, because you cannot rely on the old primary to stand down.`,
    tags: ['Failover', 'Fencing Token', 'Split Brain', 'Multi-Region'],
  },
  {
    id: 'sd-failover-2',
    category: 'System Design',
    question: 'Active-passive failover: what do you lose, and why a token instead of a timeout?',
    answer: `With asynchronous replication, writes the old primary acknowledged but had not yet shipped are lost on promotion, a non-zero **RPO**. Synchronous replication closes that gap at the cost of write latency and availability. Failback should be a deliberate step, not automatic.

Timeouts depend on clocks, and a paused process (GC, VM freeze) can wake up after its lease expired and still act. A number compared at the resource does not depend on anyone's clock. In production the orchestrator itself must be replicated, typically on a consensus store such as etcd, which can also issue the tokens.`,
    tags: ['RPO', 'Replication', 'Leases', 'Consensus'],
  },
  {
    id: 'sd-vault-1',
    category: 'System Design',
    question: 'How would you avoid hardcoded database credentials in microservices?',
    answer: `Issue **dynamic secrets with leases**, as Vault does: each caller asks for a credential, the server generates a unique short-lived username and password, records a lease with a TTL, and destroys the credential when the lease ends. Callers renew before expiry or ask again. A leak then exposes one short lease, not a shared password every service uses, and you can see which lease was used.

In my SecretVault, credentials come from the \`secrets\` module, the lease table never stores the password, the password is shown once at issue time, every endpoint needs a bearer token, and the TTL and a 24 h maximum lifetime are validated.`,
    tags: ['Secrets Management', 'Vault', 'Leases', 'TTL'],
  },
  {
    id: 'sd-vault-2',
    category: 'System Design',
    question: 'Your lease sweeper is down for 10 minutes. What is the risk, and how do you stop two renewals racing?',
    answer: `If revocation only happens in the sweeper, leases keep working past their TTL until it catches up. Add a second check: the protected system must also verify the expiry at access time. In my tests I advanced the clock without ever running the sweeper, and login was refused even though the credential still physically existed. The sweeper then only does cleanup.

For renewals, do not read, add, write. Use one conditional atomic update: set expiry to \`MIN(now + ttl, issued_at + max_lifetime)\` where the lease is not revoked and not yet expired. Each renewal computes from *now*, so two racing renewals cannot stack, and a dead lease matches no row (return 410). It is the same idea as optimistic concurrency control.`,
    tags: ['Concurrency', 'Atomic Update', 'Defense in Depth', 'Revocation'],
  },
  {
    id: 'sd-mirror-1',
    category: 'System Design',
    question: 'What is traffic shadowing, and how is it different from a canary?',
    answer: `Shadowing sends a **copy** of live requests to the new version and only compares its answers with the primary's. Users never see the shadow's response, so there is no user risk, but also no real user outcome. A canary routes a **real** slice of users to the new version: real risk, real feedback.

The shadow must be strictly less important than the user path: the copy is queued after the primary answers, sent with a timeout, and dropped when the queue is full. Mirror only safe methods by default, since a mirrored POST would charge twice, and strip credentials from the copy. In my demo it flagged 444 of 1,000 mirrored requests (44.4%) where a v2 truncated a price instead of rounding it, while users kept receiving v1's answers.`,
    tags: ['Shadow Traffic', 'Canary', 'Release Safety', 'Regression Testing'],
  },
  {
    id: 'sd-mirror-2',
    category: 'System Design',
    question: 'What can go wrong with traffic mirroring?',
    answer: `The big three are **side effects** (a shadow that writes to the production database, or calls a rate-limited third party), **PII leaving the trust boundary**, and **non-determinism** (random ids and timestamps produce false mismatches unless you ignore those fields in the comparison).

Also, unbounded buffering turns a slow shadow into an outage for the primary, so the queue must be bounded and drop under pressure; that means the comparison is a sample, not a full audit.`,
    tags: ['Side Effects', 'Backpressure', 'PII', 'Observability'],
  },
  {
    id: 'sd-lsm-1',
    category: 'System Design',
    question: 'How does an LSM tree work, and why are its writes fast?',
    answer: `A write is one sequential append to a **write-ahead log** plus an insert into an in-memory table (memtable). When the memtable is full it is flushed as an immutable sorted file (SSTable) and the log is truncated. Reads check the memtable, then SSTables from newest to oldest; the first hit wins. Deletes write a **tombstone** so older copies stay shadowed. **Compaction** merges files, keeps the newest version of each key and drops tombstones.

Writes are fast because disks like sequential appends and the sorting and merging is deferred to the background. The cost is read amplification (several files to check) and write amplification (data rewritten by compaction). In my toy, fsync on every write gave about 376 puts/s against about 14,100 without it. Compacting 20 files into one cut present-key lookups from 93 ms to 21 ms per 2,000.`,
    tags: ['LSM Tree', 'WAL', 'SSTable', 'Compaction'],
  },
  {
    id: 'sd-lsm-2',
    category: 'System Design',
    question: 'What does a bloom filter buy you in an LSM store, and when does it not help?',
    answer: `It answers "is this key definitely absent from this file?" with no false negatives and a tunable false-positive rate, so a lookup of a missing key can skip most SSTables. In mine it cut 40,000 table lookups to 705 (about 1.8% false positives).

It only pays when a skipped lookup avoids a **disk read**. My SSTables were in-memory lists, so hashing in Python cost more than a binary search and the filtered run was actually about 4x *slower* in wall-clock time. Measure the thing that is expensive in the real system, not the thing that is convenient to time.`,
    tags: ['Bloom Filter', 'Read Amplification', 'Benchmarking', 'LSM'],
  },
  {
    id: 'py-flask-1',
    category: 'Python',
    question: 'What is WSGI, and what does a framework like Flask do on top of it?',
    answer: `WSGI is a contract: the server calls \`app(environ, start_response)\`, the app calls \`start_response(status, headers)\` and returns an iterable of byte chunks. It is synchronous, one call per request. ASGI extends this for async, WebSockets and long-lived connections.

A framework adds a routing table (rules like \`/users/<int:id>\` compiled to regexes, with the literal parts escaped), a request object that parses the query, headers and a size-limited body, response building, hooks that run before the handler, error handlers, and a 404/405 distinction (405 carries an \`Allow\` header). My 200-line version also caps request bodies, returns a generic 500 without leaking exception text, and rejects CR/LF in header values to prevent response splitting.`,
    tags: ['WSGI', 'Flask', 'Routing', 'Web Security'],
  },
  {
    id: 'py-flask-2',
    category: 'Python',
    question: 'Why does Flask use a thread-local request proxy, and what is the trade-off of passing the request explicitly?',
    answer: `Flask's \`request\` is a context-local proxy so view functions need no parameters and extensions can reach the current request anywhere. The cost is hidden global state: harder to test, and it breaks if you move work to another thread or an async task.

Passing the request explicitly (as my micro framework does) is more verbose but trivial to test: build a fake environ and call the app, with no sockets. I also ran it on a real \`wsgiref\` server for a GET, a 201 POST, a 404 and a malformed-JSON 400. That server is single-threaded, so use gunicorn or waitress for real traffic.`,
    tags: ['Context Locals', 'Testing', 'Design Trade-offs', 'WSGI'],
  },
  {
    id: 'ng-zoneless-1',
    category: 'React & Angular',
    question: 'How does Angular know when to re-render, and what changes without Zone.js?',
    answer: `Zone.js patches async browser APIs (\`setTimeout\`, promises, event listeners). When the zone has nothing left to run, Angular calls \`ApplicationRef.tick()\` and checks the component tree. It cannot know *what* changed, only that *something async finished*. Without Zone.js, signals tell Angular exactly which views read a changed value, and template events, \`markForCheck\` and the \`async\` pipe also schedule a tick.

I built the same 20-widget dashboard three ways and counted. Zone.js with plain fields and default change detection: 44.2 ticks/s and 884 widget view checks/s (20 per update). Zone.js with signals and \`OnPush\`: still 44.3 ticks/s, but 44.3 checks/s (1 per update). Zoneless with signals: 35.6 ticks/s (the scheduler coalesces changes) and 44.1 checks/s, and about 34 kB less JavaScript.`,
    tags: ['Angular', 'Zone.js', 'Signals', 'Change Detection'],
  },
  {
    id: 'ng-zoneless-2',
    category: 'React & Angular',
    question: 'Is zoneless Angular faster, and what is the catch?',
    answer: `Mostly it is the signals-plus-\`OnPush\` discipline that is faster: in my measurement that alone cut view checks 20x while Zone.js was still loaded. Removing Zone.js added fewer ticks (coalescing), a smaller bundle (the polyfill) and no global monkey-patching, but zoneless also *forces* you to adopt the discipline.

The catch is the **stale UI**: a plain field mutated in an \`OnPush\` component is invisible to a zoneless app. A test shows it staying stale until \`markForCheck()\`. Anything that changes view state must be a signal, go through the \`async\` pipe, or be paired with \`markForCheck\`. Libraries that assume Zone.js may also misbehave. In Angular 18 the API was experimental (\`provideExperimentalZonelessChangeDetection\`).`,
    tags: ['Zoneless', 'OnPush', 'Performance', 'Trade-offs'],
  },
  {
    id: 'vue-headless-1',
    category: 'Vue',
    question: 'What is a headless component, and why build a table as a composable?',
    answer: `A headless component ships **behaviour and accessibility without markup or styles**: the logic lives in a composable (\`useTable\`) and you render it however you like, as a table, cards or a virtual list. A component library ships opinionated markup you then fight to override. TanStack Table and Headless UI work this way.

My \`useTable\` computes \`data -> filter -> sort -> page\` as chained \`computed\`s so only the stage whose input changed recomputes, and returns state plus helpers like \`headerProps\` (which supplies \`aria-sort\`, \`tabindex\` and Enter/Space handling). A renderless wrapper component exposes it through a slot.`,
    tags: ['Vue', 'Composables', 'Headless UI', 'Accessibility'],
  },
  {
    id: 'vue-headless-2',
    category: 'Vue',
    question: 'What are the subtle correctness details in a sortable, selectable table?',
    answer: `**Stable sort**: ties keep original order (track the original index), or multi-column sorting reshuffles rows. **Empty values sort last in both directions**; naive code puts them first when you flip to descending. **Natural comparison** (\`file2 < file10\`). **Selection by row id, not by position**, so it survives sorting, filtering and paging, and ids that disappear from the data are dropped. Reset to page 1 when the filter changes and clamp the page when data shrinks. The select-all checkbox needs an indeterminate state.

Render cell text as text, never \`v-html\`: a test confirms \`<img onerror=...>\` stays inert. A real-browser check also found my demo showing 2017-12-31 for a 2018-01-01 date, because \`toISOString()\` converts to UTC.`,
    tags: ['Stable Sort', 'Selection', 'Edge Cases', 'XSS'],
  },
  {
    id: 'dsa-prim-1',
    category: 'DSA',
    question: 'Prim vs Kruskal for a minimum spanning tree: how do you choose?',
    answer: `Both rely on the **cut property**: the cheapest edge across any cut belongs to some MST. **Prim** grows one tree, always adding the cheapest edge leaving it; with a heap it is O((V+E) log V), and with an array scan O(V^2). **Kruskal** sorts edges and adds each one that joins two components (union-find), O(E log E).

I measured Prim both ways: on 2,000 nodes with 6,000 edges the heap took 0.022 s against 0.81 s for the array version; with 1,900,000 edges (nearly complete) the heap took 28 s against 3.1 s for the array. So sparse favours the heap, dense favours the array, and they tie near 200k edges on this machine. A disconnected graph has no spanning tree; mine raises instead of returning a partial answer.`,
    tags: ['MST', "Prim's", "Kruskal's", 'Graphs'],
  },
  {
    id: 'dsa-prim-2',
    category: 'DSA',
    question: 'How is Prim different from Dijkstra, and does an MST give shortest paths?',
    answer: `Same shape (a priority queue growing a set from a start node) with a different key: Dijkstra keys by *total distance from the source*, Prim by the *single edge cost* into the tree. An MST minimises total link cost, not the cost of the path between any two nodes, so it generally does **not** give shortest paths. Use Dijkstra or Floyd-Warshall for that. Ties can produce several different MSTs with the same cost, so tests should compare cost, not edge sets.`,
    tags: ['Dijkstra', 'MST', 'Shortest Paths', 'Graphs'],
  },
  {
    id: 'dsa-shift-1',
    category: 'DSA',
    question: 'Maximum-weight set of non-overlapping jobs: why does earliest-finish greedy fail, and what replaces it?',
    answer: `Earliest-finish-first is optimal only when every job is worth the same. A cheap job that ends first can block a much more valuable one: with jobs (0-3, weight 1) and (1-5, weight 50), greedy returns 1 and the right answer is 50.

Use DP over jobs sorted by end time: \`best[i] = max(best[i-1], w[i] + best[p[i]])\`, where \`p[i]\` is the number of jobs finishing at or before job i's start, found with binary search. That is O(n log n); walk the take-flags back to recover the chosen jobs. Jobs that merely touch are compatible, which is a one-character bug (\`bisect_left\` vs \`bisect_right\`) my tests caught. 400,000 jobs took about 1.8 s in pure Python, and 400 random small cases matched a brute-force check over all subsets.`,
    tags: ['Dynamic Programming', 'Interval Scheduling', 'Binary Search', 'Greedy'],
  },
  {
    id: 'dsa-shift-2',
    category: 'DSA',
    question: 'How does weighted interval scheduling differ from interval partitioning?',
    answer: `Weighted interval scheduling uses **one resource** and picks the best compatible subset (a DP). Interval partitioning asks how many resources (rooms, machines) you need so that *every* job runs, and a greedy by start time with a min-heap of end times solves it; the answer equals the maximum number of simultaneously overlapping jobs. Different question, different technique: one maximises value on a single machine, the other minimises machines for all jobs.`,
    tags: ['Interval Scheduling', 'Greedy', 'Heaps', 'Scheduling'],
  },
  {
    id: 'dsa-match-1',
    category: 'DSA',
    question: "Explain Kuhn's algorithm for bipartite matching and why augmenting paths work.",
    answer: `Take left vertices one at a time. If one of their options is free, take it. Otherwise ask whether the current owner of an option could move to a different one, and so on; that chain is an **augmenting path**. It starts and ends at unmatched vertices, so it has one more non-matching edge than matching edges, and flipping it grows the matching by one without un-assigning anyone. A matching is maximum exactly when no augmenting path exists (Berge's theorem). Time is O(V * E); Hopcroft-Karp improves it to O(E sqrt(V)).

On random graphs greedy ("take the first free task") left 6 to 15% of the possible assignments on the table; Kuhn found them all. I search with a BFS so a 3,000-long chain cannot hit Python's recursion limit.`,
    tags: ['Bipartite Matching', 'Augmenting Path', 'Graphs', 'Hopcroft-Karp'],
  },
  {
    id: 'dsa-match-2',
    category: 'DSA',
    question: 'How can you prove your matching is maximum without trusting the algorithm?',
    answer: `Konig's theorem: in a bipartite graph the size of a maximum matching equals the size of a minimum vertex cover. Build a cover (walk alternating paths from unmatched left vertices; the cover is the unreached left vertices plus the reached right ones) and check that it covers every edge and has the same size as the matching. If both hold, no larger matching can exist, because every matching edge needs its own cover vertex. My tests check this on 500 random graphs, alongside an exhaustive bitmask DP. Matching is also max-flow on a unit-capacity network.`,
    tags: ['Konig Theorem', 'Vertex Cover', 'Max Flow', 'Verification'],
  },
  {
    id: 'dsa-zen-1',
    category: 'DSA',
    question: 'How does the Z-algorithm run in O(n), and how do you use it to find a pattern?',
    answer: `\`Z[i]\` is the length of the longest substring starting at i that matches a prefix of the string. Keep a **Z-box** \`[l, r)\`, the rightmost such match. For a new position inside the box, \`Z[i]\` starts at \`min(r - i, Z[i - l])\` by copying a value already computed, and characters are compared only past \`r\`, which only moves right, so total work is about 2n.

To search, run Z on \`pattern + SEP + text\`. Any text position with \`Z >= len(pattern)\` is a match. The separator must not occur in either string (I used a sentinel object, not a character), otherwise Z-values can run across the boundary. Compared with KMP, both are linear; KMP preprocesses only the pattern, Z works on the combined string and is often easier to explain.`,
    tags: ['Z-Algorithm', 'String Matching', 'KMP', 'Linear Time'],
  },
  {
    id: 'dsa-zen-2',
    category: 'DSA',
    question: 'You benchmarked your Z-search against the built-in and it lost. What do you conclude?',
    answer: `That asymptotics are not the whole story. On a 3.5 MB log with 20 patterns, \`str.find\` took 60 ms, a Z run per pattern 32 s (543x slower) and Aho-Corasick about 1 s (18x slower). All three scale linearly; the built-in wins because it is C and mine is interpreted Python. Hand-rolled linear algorithms matter when you need the Z-array itself, in a compiled language, or in an interview.

One more lesson: the idea of putting all patterns in front of the text and running Z once does not work. Z only measures matches against the *prefix of the whole string*, i.e. the first pattern, so the others are silently missed (a test shows it). The real single-pass method is Aho-Corasick, a trie with failure links.`,
    tags: ['Benchmarking', 'Aho-Corasick', 'Multi-Pattern Search', 'Engineering Judgment'],
  },
  {
    id: 'react-cursor-1',
    category: 'React & Angular',
    question: 'How do you build live multiplayer cursors in React, and why throttle?',
    answer: `A hook owns a WebSocket: connect, send your position as fractions of the stage (0 to 1) so different window sizes line up, receive other people's positions, and reconnect on drop. Mouse events fire far faster than the network or other clients need, so **throttle to about 30 per second with a trailing edge**, which guarantees the final position is always delivered. In a real-browser check 600 pointer moves became 88 sends.

Reconnect with **exponential backoff and full jitter**, otherwise every client retries at the same instant (thundering herd). Treat the relay as untrusted: validate every frame (types, finite numbers, name length, colour format) and render names as React text, never HTML.`,
    tags: ['WebSocket', 'Throttling', 'Backoff', 'React Hooks'],
  },
  {
    id: 'react-cursor-2',
    category: 'React & Angular',
    question: 'What security and robustness issues does a WebSocket relay have?',
    answer: `Browsers do **not** apply the same-origin policy to WebSockets, so another website's script can open a connection to your server from the user's browser (cross-site WebSocket hijacking). Check the \`Origin\` header against an allow-list. Also bound everything: a maximum frame size, a per-client rate limit (dropping excess cursor moves is safe because they are lossy), a client cap, and validated and clamped inputs. Add a heartbeat (ping/pong) so peers that vanish without closing, like a closed laptop, are removed.

Two bugs I found by testing: unstable effect dependencies (an inline function option) caused a reconnect on every render, and my first version deleted a peer after 5 seconds without movement and then ignored its later moves, found only in a real two-tab browser run. The fix marks peers idle and fades them instead of deleting them.`,
    tags: ['WebSocket Security', 'Origin Check', 'Rate Limiting', 'Heartbeat'],
  },
  {
    id: 'sd-causal-1',
    category: 'System Design',
    question: 'How do vector clocks detect concurrent writes in a Dynamo-style store?',
    answer: `Each version carries a clock, a map of node to counter. A coordinator bumps its own counter on every write. Comparing two clocks gives four outcomes: **equal**, **A before B** (every counter in A is at most B's), **B before A**, or **concurrent** (each has a counter the other lacks).

Concurrent versions are never silently discarded. The store keeps both as **siblings** and returns them on read; the application merges them (for a shopping cart, a set union) and writes back with a clock that dominates both, which collapses the siblings.

What I measured: three real server processes, two clients writing the same key through different nodes, the conflict was detected, the union write resolved it, and all nodes converged to one version. A bug I found: versions with equal clocks annihilated each other and zero counters made clocks non-canonical; fixing it needed canonical clocks and a deterministic tie-break.

**Known limitation (tested and documented):** with plain per-node clocks, two clients writing through the **same** node look causally ordered even though they were concurrent, so one overwrites the other. Dotted version vectors fix this.`,
    tags: ['Vector Clocks', 'Siblings', 'Dynamo', 'Eventual Consistency'],
  },
  {
    id: 'sd-causal-2',
    category: 'System Design',
    question: 'Last-write-wins versus vector clocks: when would you choose each?',
    answer: `**Last-write-wins (LWW)** keeps the write with the highest timestamp. It is simple and needs no merge logic, but it depends on synchronised clocks and **silently loses** one of two concurrent writes. Acceptable for data where a lost update is harmless (a "last seen" time, a cache).

**Vector clocks** detect the concurrency so nothing is lost, at the cost of pushing conflict resolution to the application, storing siblings, and growing clocks with the number of writers (needs pruning in real systems).

A third option is a **CRDT**, which makes merge automatic and commutative (a grow-only set, a counter) so no sibling handling is needed, but only for data shaped like one.

Rule of thumb: LWW for overwritable facts, vector clocks plus an application merge when losing a write is a bug (carts, collaborative edits), CRDTs when the data type allows it. Cluster endpoints should also be authenticated; my demo nodes require a bearer token of at least 16 characters.`,
    tags: ['LWW', 'CRDT', 'Conflict Resolution', 'Trade-offs'],
  },
  {
    id: 'py-schema-1',
    category: 'Python',
    question: 'How do Python descriptors work, and how would you build a validating model on them?',
    answer: `A descriptor is an object with **__get__**, **__set__** and optionally **__set_name__** placed on a class. When you assign obj.price = 5, Python calls the descriptor's __set__, so validation and coercion live in one reusable place instead of every __init__.

My mini-library: a Field descriptor (type, default, required, validators) records its attribute name in __set_name__; **__init_subclass__** on the base model collects all fields at class creation without a metaclass; the constructor assigns every field and **collects all errors** into one ValidationError with paths such as items[2].qty, rather than stopping at the first.

Details that mattered: **bool is a subclass of int**, so a naive check lets True pass as an integer (a test caught it); mutable defaults must be copied per instance or two objects share one list; nested models need a depth limit (I used 32) so a hostile payload cannot recurse forever; strict mode refuses to turn "5" into 5. Known quirk I documented: validators run twice per construction.`,
    tags: ['Descriptors', '__set_name__', '__init_subclass__', 'Validation'],
  },
  {
    id: 'py-schema-2',
    category: 'Python',
    question: 'Why report every validation error at once, and what are the pitfalls of coercion?',
    answer: `Returning all errors in one pass lets a form or API client fix everything in one round trip, and a path (user.addresses[1].zip) tells them exactly where. First-error-only validation forces repeated submits.

Coercion (lax mode) is friendly but ambiguous: should "1" become 1, "true" become True, 3.7 become 3? Silent coercion hides bugs and can change meaning, so offer a **strict** mode and make lax rules explicit and tested. Edge cases to decide deliberately: bool versus int, numeric strings, None versus missing, float to int truncation, huge strings and deep nesting (cap both).

This is the same trade-off Pydantic exposes. Mine is deliberately small and I tested it with mutations (first-error-only, bool-as-int, shared mutable default, nesting limit removed); one mutant only died after I added a 40-level nesting test, which is a reminder that a test that passes for the wrong reason proves nothing.`,
    tags: ['Validation', 'Coercion', 'Error Reporting', 'Pydantic'],
  },
  {
    id: 'dsa-cms-1',
    category: 'DSA',
    question: 'How does a Count-Min Sketch work and what are its guarantees?',
    answer: `A d by w grid of counters with d independent hash functions. To add a key, increment one counter in every row. To estimate, take the **minimum** across rows. Collisions only ever add, so the estimate is **never below** the true count; the minimum picks the least-polluted row.

Guarantee: with width w = ceil(e / epsilon) and depth d = ceil(ln(1 / delta)), the estimate exceeds the truth by more than epsilon times N with probability at most delta, where N is the total of all counts.

Measured on 1,000,000 events over about 101,000 distinct keys: a plain Counter used roughly 4 MB while the sketch used about 0.11 MB (about 36 times less), but pure Python made the sketch roughly 20 to 30 times slower. The top-10 error was about 0.9 percent (standard) and 0 percent with **conservative update** (only raise counters that are at the current minimum). On a tiny 20-wide sketch the top-10 error reached 63 percent, which shows the width must match the traffic.`,
    tags: ['Count-Min Sketch', 'Probabilistic Data Structures', 'Heavy Hitters'],
  },
  {
    id: 'dsa-cms-2',
    category: 'DSA',
    question: 'When is an approximate counter the right tool instead of a hash map?',
    answer: `Use it when the key space is huge or unbounded and memory is the constraint, and an answer within epsilon times N is acceptable: trending hashtags, top URLs, network heavy hitters, per-user rate limiting at scale.

Do not use it when you need exact counts (billing), when you must enumerate all keys (a sketch cannot list what it holds; I paired it with a small top-K heap), or when the data is small enough to fit in memory anyway.

Practical points: sketches are **mergeable** (add two grids of equal size and seed), so they work across shards; they do not support deletion without a counting variant; hash quality matters (I used blake2b double hashing); and you must size from the error target, not guess. In my measurements the honest result is a trade, not a win: far less memory, noticeably more CPU in pure Python.`,
    tags: ['Space-Time Trade-off', 'Streaming', 'Top-K', 'Mergeable Sketches'],
  },
  {
    id: 'dsa-rmq-1',
    category: 'DSA',
    question: 'Sparse table versus segment tree for range minimum queries?',
    answer: `A **sparse table** precomputes the minimum of every window of length 2^k. A query over [l, r] takes two overlapping windows and a min, which is fine for minimum because overlapping does not double count: **O(1) per query**, **O(n log n)** build and memory, and it is **static**.

A **segment tree** answers a query in O(log n), supports **point updates** in O(log n), and uses O(n) memory.

Measured on 100,000 elements and 10,000 queries: brute force 9.69 s, segment tree 0.055 s, sparse table 0.010 s (about 955 times faster than brute force and 5.4 times faster than the segment tree). Rebuilding the sparse table cost about as much as 30,000 segment-tree updates, so it only wins if updates are rare.

Rule: read-heavy and immutable gives sparse table; mixed reads and writes gives segment tree; the overlap trick works only for idempotent operations (min, max, gcd), not sum.`,
    tags: ['Sparse Table', 'Segment Tree', 'RMQ', 'Idempotent Operations'],
  },
  {
    id: 'dsa-rmq-2',
    category: 'DSA',
    question: 'How do you test a data structure like this so you trust it?',
    answer: `Compare it with an obviously correct **brute-force oracle** on many random inputs, including every possible range on small arrays, then check boundary cases: single element, full range, l equal to r, powers of two, and invalid ranges.

Then **mutation test** the tests: deliberately introduce plausible bugs (use ceil instead of floor for the level, off by one in the second window, take the wrong half in the tree) and confirm the suite fails. All three of mine were caught. Hand-written expected values can be wrong too: one of mine was, and the oracle comparison exposed it, so I trusted the oracle over my arithmetic.

Finally measure rather than assert performance claims, and report what was measured and on what size of input.`,
    tags: ['Testing', 'Oracle', 'Mutation Testing', 'Benchmarking'],
  },
  {
    id: 'vue-quickfind-1',
    category: 'Vue',
    question: 'How do you build a typeahead that never shows stale results?',
    answer: `The bug: type l, la, lap and three requests fly; the one-letter response is slowest, arrives last and overwrites the results for lap. Three independent layers fix it:

1. **Debounce**: wait until typing pauses so you send one request, not one per keystroke.
2. **Abort**: an AbortController cancels the previous request when a new one starts.
3. **Sequence guard**: a counter per request; a response that is not for the latest one is ignored. This matters because not every transport honours abort and a response may already be in flight.

Also handle: an empty or too-short query clears results and cancels in-flight work; errors from superseded requests are ignored; unmounting clears the timer and aborts. In Vue this is a composable using onScopeDispose for cleanup.

I made each layer switchable so a test reproduces the naive bug (3 requests, stale response wins). Mutation results: removing the guard fails 3 tests, removing abort fails 1, removing cancel-on-clear fails 1. I verified with fake timers and a controllable fake transport, not in a real browser.`,
    tags: ['Debounce', 'AbortController', 'Race Conditions', 'Vue Composables'],
  },
  {
    id: 'vue-quickfind-2',
    category: 'Vue',
    question: 'What makes a search box accessible and safe to render?',
    answer: `Accessibility: the input has role combobox with aria-expanded and aria-activedescendant; the results are a listbox of options with aria-selected; arrow keys move (and wrap), Enter selects, Escape closes; a live region announces "N results" so screen-reader users know something changed.

Safety: highlight matches by returning **segments** (text plus a match flag) and rendering the matched part in a mark element, never by building an HTML string. Then hostile result text such as an img tag with onerror stays inert text; a test asserts no img element is created. Also never put user input into a regular expression unescaped: treat regex characters literally (a query of "(" or "." must not throw or match everything).`,
    tags: ['ARIA Combobox', 'Keyboard Navigation', 'XSS', 'Highlighting'],
  },
  {
    id: 'sd-tenant-1',
    category: 'System Design',
    question: 'How does Postgres row level security isolate tenants, and what can go wrong?',
    answer: `All tenants share one table with a tenant_id column. A policy says a row is visible and writable only when tenant_id equals the session setting app.tenant_id. Each request runs in a transaction that sets that value from the **server-side** authenticated identity (never from client input) using set_config with the local flag, then runs ordinary queries **without** any tenant WHERE clause: the database adds it. A forgotten filter can no longer leak data.

Design details: the policy has USING for reads and WITH CHECK for writes; the setting is read with current_setting(name, true) so an unset value is NULL and **fails closed** (zero rows, inserts fail); FORCE ROW LEVEL SECURITY applies it to the table owner too; cross-tenant ids return the same 404 as missing ones so ids cannot be probed.

Pitfalls: **superusers and BYPASSRLS roles skip RLS** (a test documents this, so the app runs SET LOCAL ROLE to an unprivileged role); **connection pools**, so the setting must be transaction-local or one tenant's identity leaks into the next request (tested); role names cannot be bind parameters, so validate them strictly.

Verified on PGlite (Postgres in WebAssembly), not on a full server.`,
    tags: ['Row Level Security', 'Multi-Tenancy', 'Fail Closed', 'Connection Pooling'],
  },
  {
    id: 'sd-tenant-2',
    category: 'System Design',
    question: 'Shared table with RLS, schema per tenant, or database per tenant?',
    answer: `**Shared table + tenant_id (+ RLS)**: cheapest, one migration, easy cross-tenant analytics; isolation is only as strong as the policy, noisy neighbours share resources, and per-tenant restore is hard.

**Schema per tenant**: namespace-level separation and easier per-tenant export; migrations run N times and the catalog gets heavy at thousands of tenants.

**Database per tenant**: strongest isolation, per-tenant backup, restore and placement (a regulated customer can get their own region); highest cost in connections, operations and fleet management.

Choose by tenant count and isolation requirement: thousands of small tenants lean shared plus RLS; a handful of large or regulated tenants lean database-per-tenant; many systems mix (shared for the long tail, dedicated for whales). Always index tenant_id, and consider per-tenant rate limits for fairness.`,
    tags: ['Multi-Tenancy', 'Isolation Models', 'Trade-offs', 'Compliance'],
  },
  {
    id: 'sd-raft-1',
    category: 'System Design',
    question: 'Explain how Raft elects a leader and why it is safe.',
    answer: `Time is divided into **terms**. A follower that hears nothing from a leader for a randomised timeout (mine: 150 to 300 ms) becomes a candidate, increments its term, votes for itself and sends RequestVote. Each node votes **at most once per term** and only for a candidate whose log is **at least as up to date** as its own (compare last term, then last index). A candidate with a majority becomes leader and sends heartbeats (25 ms) to stop new elections. Any message with a higher term makes a node step down.

Safety comes from overlapping majorities: two leaders in the same term would need two disjoint majorities, impossible, so there is **at most one leader per term**. The up-to-date check guarantees any elected leader already has every committed entry. Randomised timeouts make split votes rare and self-resolving.

In my simulation (5 nodes, seed 7) a leader was elected at 187 ms, killed, and a new one took over 166 ms later, with committed data intact. Random timeouts also mean failover time is not constant, and these milliseconds are simulated, not wall-clock.`,
    tags: ['Raft', 'Leader Election', 'Terms', 'Consensus'],
  },
  {
    id: 'sd-raft-2',
    category: 'System Design',
    question: 'How does Raft replicate the log, and why can a leader not commit old-term entries by counting replicas?',
    answer: `The leader appends a command, sends AppendEntries with the previous index and term. A follower accepts only if its log matches at that point (the **consistency check**); otherwise the leader backs up and retries, and the follower **truncates conflicting entries** and adopts the leader's. An entry is **committed** once a majority has it; the leader then advances the commit index and followers apply entries in order to their state machine.

The subtle rule (section 5.4.2): a leader only commits entries **from its own term** by counting replicas. An older-term entry replicated on a majority can still be overwritten by a later leader who lacks it; it becomes committed indirectly when a current-term entry after it commits. A test constructs exactly this state and checks the commit index does not advance.

Partitions: the minority side cannot commit (no quorum), and after healing its uncommitted entry is overwritten. I checked election safety, log matching and state-machine prefix agreement under 10 seeded random crash, partition and drop runs, and caught six deliberate bugs with mutation testing. This is a simulation: no persistence, membership change or snapshots.`,
    tags: ['Raft', 'Log Replication', 'Commit Rules', 'Partitions'],
  },
  {
    id: 'react-tinystore-1',
    category: 'React & Angular',
    question: 'How does a Zustand-style store work with useSyncExternalStore, and why does it beat Context for updates?',
    answer: `The store holds immutable state, a set of listeners, getState, setState and subscribe. useSyncExternalStore subscribes a component and reads a snapshot; it is the React 18 API that stays correct under concurrent rendering (no tearing).

Context re-renders **every consumer** whenever the provided value changes. With a store each component passes a **selector** and re-renders only when its selected slice changes. In my test, changing field a re-rendered both Context consumers (2 of 2) but only the one reading a with the store.

Crucial detail: getSnapshot must return a **stable** value. A selector that builds a new object each call makes React see a changed snapshot every time and loop. So I memoise per state object and reuse the previous selection when an equality function (shallowEqual) says nothing changed. A setState that changes nothing keeps the same state object and does not notify.

A bug a test caught in my first version: caching only by state meant swapping the selector between renders still showed the old slice; the cache now also tracks the selector.`,
    tags: ['useSyncExternalStore', 'Selectors', 'Re-renders', 'Context vs Store'],
  },
  {
    id: 'react-tinystore-2',
    category: 'React & Angular',
    question: 'What belongs in store middleware, and what are the persistence pitfalls?',
    answer: `Middleware wraps the set function so cross-cutting concerns stay out of components: logging (previous state, partial, next state), persistence, devtools, validation. Order matters: the first in the list is outermost.

Persistence pitfalls: only save a **whitelist** of keys; treat what you load as **untrusted** (corrupt JSON, an array instead of an object, unknown keys, and a __proto__ key must be ignored, never merged blindly); storage can throw (quota, private mode) and that must not break setState; version the key so old shapes can be dropped.

Other store pitfalls I tested: never mutate state in place (snapshots would not change and React would not re-render); iterate a **copy** of the listeners so a listener can unsubscribe or subscribe during notification; and StrictMode double-mounts effects, so subscription and cleanup must be symmetrical.`,
    tags: ['Middleware', 'Persistence', 'Immutability', 'StrictMode'],
  },
  {
    id: 'dsa-circuit-1',
    category: 'DSA',
    question: 'How does Tarjan find circular dependencies, and why write it iteratively?',
    answer: `A circular group is a **strongly connected component** (every module reaches every other) of size above one, or a module that imports itself. Tarjan finds all components in one depth-first search in **O(V+E)**: each node gets a discovery index and a low-link (the smallest index reachable via the stack); when a node's low-link equals its own index it is the root of a component and everything above it on the stack belongs to it.

The recursive version raises RecursionError on long chains, so I used an explicit stack of (node, next-neighbour). A test closes a ring of 50,000 modules and finds the single giant cycle.

Measured on random graphs with two edges per node: 300 modules took 1.1 ms versus 31 ms for a reachability brute force (29 times faster), 1,000 modules 3.6 ms versus 296 ms (81 times), and 200,000 modules 1.9 s. For each group the tool prints one concrete shortest cycle found by BFS. Limits: dynamic imports, path aliases and type-only imports are not distinguished.`,
    tags: ['Tarjan', 'SCC', 'Import Graph', 'Iterative DFS'],
  },
  {
    id: 'dsa-circuit-2',
    category: 'DSA',
    question: 'How do you resolve imports reliably when scanning a codebase?',
    answer: `Parse, do not grep: for Python use the ast module, which handles multi-line and aliased imports; for JavaScript and TypeScript a regex over import, export-from and require with relative specifiers is a pragmatic approximation.

Resolution rules matter. Python relative imports depend on the importing module's package and the dot level (an off-by-one here silently changes the graph; a test caught my mutation of it). "from . import a" inside a package's __init__ means the submodule a, not the package itself; my first version recorded a false self-cycle until a tightened test showed it. JS needs extension guessing and index-file resolution. Skip node_modules, venvs and build output, tolerate syntax errors, and decide what to do about conditional imports.

Then validate the graph builder with temporary directories in tests, and the cycle finder against a brute-force oracle on random graphs.`,
    tags: ['AST', 'Import Resolution', 'Static Analysis', 'Testing'],
  },
  {
    id: 'sd-cdc-1',
    category: 'System Design',
    question: 'How does trigger-based change data capture work, and how do you avoid losing or duplicating events?',
    answer: `A trigger on the table writes every insert, update and delete into an append-only **change_log** (sequence number, operation, row image as JSON, writer transaction id) **in the same transaction** as the change, so rolled-back writes never appear. A consumer reads the log in order and applies it elsewhere.

**No loss on crash:** the consumer stores its offset in the destination, in the **same transaction** as the applied rows. A crash before commit rolls back both; on restart it resumes from the old offset. My demo killed a consumer mid-batch: the offset stayed 0, then 16 events were applied after restart and source and replica matched.

**No harm from duplicates:** delivery is at-least-once, so applies are idempotent upserts guarded by the event sequence (an old event cannot overwrite newer state), and deletes leave a tombstone so a replayed old insert cannot resurrect a row.

**Commit-order gap:** a sequence number is assigned at insert, but a slow transaction may commit after a later one, and a simple "seq greater than offset" cursor would skip it forever. Reading only events whose transaction id is older than the oldest open transaction avoids that. I tested this with a fabricated row, not with concurrent writers (my test database was single-connection).`,
    tags: ['CDC', 'Outbox', 'Idempotency', 'Exactly-Once Effect'],
  },
  {
    id: 'sd-cdc-2',
    category: 'System Design',
    question: 'Triggers versus WAL-based CDC versus polling an updated_at column?',
    answer: `**Triggers**: simple, transactional, no extra infrastructure and works on any Postgres, but they add write latency, are per-table schema objects to maintain, and the log table needs retention.

**WAL-based CDC** (logical decoding, Debezium): no write-path cost, sees every table and the exact commit order, but needs replication slots (an unconsumed slot makes the primary retain WAL and can fill the disk), more components and operational skill.

**Polling updated_at**: easiest, but **misses deletes**, can miss rows with equal timestamps or long transactions, and re-reads data.

Pick polling for low-stakes sync, triggers for a modest system that wants transactional capture without new infrastructure, and WAL-based for high volume or many tables. Whichever you pick, design the consumer for duplicates and replays, and monitor lag.`,
    tags: ['Logical Decoding', 'Debezium', 'Polling', 'Trade-offs'],
  },
  {
    id: 'ng-widgetdock-1',
    category: 'React & Angular',
    question: 'How do you create Angular components dynamically, and why use setInput?',
    answer: `Inject or query a ViewContainerRef and call createComponent with the component class. You get a ComponentRef holding the instance and its host view. Set inputs with **ref.setInput(name, value)**, not by assigning properties: setInput goes through Angular's input machinery and marks an **OnPush** component dirty, so it re-renders; a plain assignment would leave it stale. Subscribe to outputs on the instance, and call **ref.destroy()** to run ngOnDestroy and remove the DOM. Reordering uses ViewContainerRef.move.

In WidgetDock the host is an ng-container inside the dock. A test counts live timers in the clock widget: zero after removing a widget and zero after destroying the whole dock, so there are no leaks. Destroying the host view also destroys the created children.

Verified with 16 Jasmine tests in headless Chrome and a successful production build; I did not test drag and drop or lazy-loaded widgets.`,
    tags: ['ViewContainerRef', 'createComponent', 'setInput', 'OnPush'],
  },
  {
    id: 'ng-widgetdock-2',
    category: 'React & Angular',
    question: 'How do you make dynamic component creation safe against untrusted input?',
    answer: `The type name and inputs may come from a saved layout, a URL or a server, so treat them as untrusted. Use a **registry as an allow-list**: look the component up with an own-property check (a plain object lookup would accept __proto__, constructor or toString), reject unknown types, and for each type declare which inputs are allowed and what type and size they have. Apply only those; drop the rest (wrong types, non-finite numbers, over-long strings). Never use the input to pick arbitrary classes or to build HTML; render text by interpolation so markup stays text (a test confirms an img with onerror is inert).

Persistence is also untrusted: restore must survive corrupt JSON, wrong shapes, unknown types and huge lists (I cap at 24 widgets), and storage errors must not break the UI. Add resource limits so a hostile layout cannot create thousands of components.`,
    tags: ['Allow-list', 'Input Validation', 'Prototype Pollution', 'localStorage'],
  },
  {
    id: 'dsa-tsp-1',
    category: 'DSA',
    question: 'How does the Held-Karp algorithm solve the travelling salesman problem exactly?',
    answer: `Brute force tries all (n-1)! orders. Held-Karp notices overlapping subproblems: let dp[mask][j] be the cheapest path that starts at the start city, visits exactly the cities in the bitmask, and ends at j. Extend a state by one unvisited city k: dp[mask | k][k] = min over j of dp[mask][j] + dist[j][k]. The answer is the minimum over j of dp[full][j] plus the return leg. Parent pointers rebuild the actual route.

Complexity is **O(n squared times 2 to the n)** time and O(n times 2 to the n) memory. Measured in pure Python: 10 cities 0.006 s versus 1.03 s brute force, 14 cities 0.17 s, 16 cities 0.77 s. I refuse above 22 cities because the table would not fit in memory.

It also handles asymmetric and one-way costs (infinity for no road), open paths, any start, and returns infinity when a city is unreachable. 60 random instances matched the brute-force oracle, and mutants such as forgetting the return leg or reversing edge direction were all caught. Beyond roughly 20 cities use heuristics (nearest neighbour with 2-opt, Christofides, OR-Tools).`,
    tags: ['Held-Karp', 'Bitmask DP', 'TSP', 'NP-Hard'],
  },
  {
    id: 'dsa-tsp-2',
    category: 'DSA',
    question: 'When is a greedy nearest-neighbour route good enough, and how do you know?',
    answer: `Nearest neighbour is O(n squared), trivial to code and often a decent start, but it has no quality guarantee: it can take a very long final edge to return home. In my benchmark on random points it was worse than optimal by 5 percent at 8 cities, 15 percent at 10, 4 percent at 14 and 10 percent at 16, a single instance per row, so treat these as illustrative, not a rule.

You know only by comparing with an exact answer on instances small enough to solve (that is what Held-Karp is for), or with a lower bound at scale. In production: use a heuristic plus local search (2-opt, Or-opt), measure the gap on representative cases, and keep an exact solver for small, high-value routes or for validating the heuristic. A heuristic that has never been compared with the optimum is an unmeasured guess.`,
    tags: ['Heuristics', 'Approximation', 'Benchmarking', 'Engineering Judgment'],
  },
  {
    id: 'sd-ledger-1',
    category: 'System Design',
    question: 'How does an event-sourced ledger stay correct when two requests update the same account at once?',
    answer: `Every account has a **version**, and an append states the version it expects (**optimistic concurrency**). The table has UNIQUE(account_id, version), so if two writers both read version 7 and both try to write version 8, the database lets exactly one win and the other gets a ConcurrencyError and must re-read and retry. No lock is held while the caller thinks.

Business rules (no overdraft) are checked against the state rebuilt from events at that version, so a retry re-validates against fresh data. Immutability is enforced in the database with BEFORE UPDATE/DELETE triggers, not just by convention.

I tested it with 20 tests and 7 deliberately broken variants of the code, and all of them were caught. Balances come from replaying events; snapshots every 10 events are only a cache and can be rebuilt.`,
    tags: ['Event Sourcing', 'Optimistic Concurrency', 'SQLite', 'Ledger'],
  },
  {
    id: 'sd-ledger-2',
    category: 'System Design',
    question: 'Why snapshot an event-sourced aggregate, and what do you do when the snapshot is wrong?',
    answer: `Replaying every event makes reads O(events). A **snapshot** stores the folded state at version N, so a read loads the snapshot and replays only events after N (here, every 10 events).

A snapshot is a **derived cache**, never the source of truth. If a bug produced bad snapshots, you delete them and rebuild from the immutable log (rebuild_snapshots), which is only possible because the events themselves can never be updated. Point-in-time questions ("what was the balance last Tuesday?") are answered by replaying events up to that time, not from the snapshot.

Trade-off: more storage and one more thing to keep consistent, in exchange for bounded read cost.`,
    tags: ['Snapshots', 'Event Sourcing', 'CQRS'],
  },
  {
    id: 'py-injecto-1',
    category: 'Python',
    question: 'How does a dependency-injection container resolve constructor arguments, and how do you detect cycles?',
    answer: `The container reads each constructor's type hints (typing.get_type_hints), recursively resolves each hinted type from its registrations, and calls the constructor with the results. That is "auto-wiring".

**Cycle detection:** keep the current resolution path; if a type is requested while it is already on the path, raise an error that prints the chain (A -> B -> A) instead of recursing until a RecursionError. The path has to be **thread-local**: with a shared stack, two threads resolving different services at the same time would see each other's entries and report false cycles. I had a mutant with a shared stack and a test redesign was needed before the suite caught it.

**Lifetimes:** transient (new each time), singleton (one per container, created under a lock so two threads cannot build two). The "no lock" mutant only died after I put a short sleep in the constructor to widen the race window.`,
    tags: ['Dependency Injection', 'Type Hints', 'Thread Safety'],
  },
  {
    id: 'py-injecto-2',
    category: 'Python',
    question: 'What are the common dependency-injection lifetime mistakes?',
    answer: `The classic one is the **captive dependency**: a long-lived (singleton) object holds a reference to a short-lived (per-request) one, so the short-lived object lives far longer than intended and may carry stale or per-user state. A singleton should only depend on singletons.

Others: forgetting that a singleton is shared across threads (it must be thread-safe), creating singletons lazily without a lock (two instances under a race), and hiding dependencies with a global service locator instead of constructor parameters, which makes code harder to test.

Why use DI at all: the dependencies are visible in the constructor, and tests can pass fakes without monkey-patching.`,
    tags: ['Dependency Injection', 'Lifetimes', 'Testing'],
  },
  {
    id: 'dsa-wordguard-1',
    category: 'DSA',
    question: 'How does Aho-Corasick find many patterns in one pass, and when is it NOT worth using?',
    answer: `Build a **trie** of all patterns, then add **failure links** with a BFS: for each node, the longest proper suffix that is also a trie prefix. When a character has no child, follow failure links instead of restarting, so the text is scanned once, O(text + matches), independent of the number of patterns. A **dictionary-suffix link** jumps straight to the next node that ends a pattern, so reporting matches is output-sensitive.

My honest measurement (1.12 MB of text, pure Python): Aho-Corasick took about 0.7 to 1.2 s whether there were 10 or 10,000 patterns, but a simple loop of str.find (C speed) was about **3x faster than Aho-Corasick at 500 patterns and only lost beyond roughly 1,500 to 2,000 patterns** (5.5x slower at 10,000). The "40x faster at 500 patterns" claim in the plan was not reproduced. In pure Python the constant factor matters; in a compiled language the crossover is much earlier.

Correctness detail: case-insensitive matching needs per-character casefold with a map back to original offsets, because casefold can change string length.`,
    tags: ['Aho-Corasick', 'Trie', 'String Matching', 'Benchmarking'],
  },
  {
    id: 'dsa-wordguard-2',
    category: 'DSA',
    question: 'How do you make a profanity filter that does not flag "class" because it contains "ass"?',
    answer: `This is the **Scunthorpe problem**. Plain substring matching cannot know word boundaries. The fix is a **whole-word mode**: after the automaton reports a match at [start, end), accept it only if the characters just before start and just after end are not letters or digits.

The automaton still finds every candidate in one pass; the boundary check is O(1) per match. I tested it against a brute-force oracle (136 tests). Remaining limits: leetspeak ("a$$"), Unicode confusables and languages without spaces need normalisation or different tokenisation, so a filter like this is a first line of defence, not a guarantee.`,
    tags: ['Word Boundaries', 'Text Filtering', 'Edge Cases'],
  },
  {
    id: 'sd-pncounter-1',
    category: 'System Design',
    question: 'How can a counter be incremented and decremented on several replicas during a partition and still converge?',
    answer: `Use a **PN-Counter CRDT**: two grow-only counters per replica, P (increments) and N (decrements), stored as maps replica_id -> count. The value is sum(P) - sum(N). A replica only ever increases its own slots, and **merge is the element-wise max** of each slot.

That merge is **commutative, associative and idempotent**, so replicas can exchange state in any order, any number of times, and duplicated or reordered messages are harmless. In my simulation three replicas were partitioned and counted [69, 65, 61]; after merging they all showed 195 = the true total.

A plain number replicated with "last write wins" would lose updates. Limits: a CRDT counter cannot enforce a bound (for example "never below zero" or "stock never oversold"); that needs coordination.`,
    tags: ['CRDT', 'PN-Counter', 'Eventual Consistency', 'Partition Tolerance'],
  },
  {
    id: 'sd-pncounter-2',
    category: 'System Design',
    question: 'Why did property tests on your CRDT find a bug that example tests missed?',
    answer: `CRDT correctness is a set of **laws** (merge is commutative, associative, idempotent; value never decreases through merge), and laws are best tested by generating many random operation histories and checking them, not by hand-picked examples.

The law tests exposed a real bug: increment(0) created a slot {replica: 0}, so two states that were semantically equal compared as different (one had an explicit zero slot, the other had no slot). Convergence is defined by state equality, so that broke the guarantee. The fix was a **canonical state**: never store zero slots.

Lesson: when equality is part of your correctness argument, define the canonical form explicitly.`,
    tags: ['Property Testing', 'CRDT', 'Canonical Form'],
  },
  {
    id: 'vue-routecraft-1',
    category: 'Vue',
    question: 'How does a client-side router work without a library, and what is the security trap with redirects?',
    answer: `A router maps a URL to a route using a matcher (path patterns like /users/:id compiled to regular expressions), pushes entries with the **History API** (pushState), and listens to **popstate** so the back and forward buttons work. Navigation guards run before the change and can allow, cancel or redirect.

**Open-redirect protection:** login flows often use ?redirect=/some/page. If you navigate to whatever that value says, an attacker can craft a link that sends the user to another site. Only accept values that are same-origin relative paths (start with a single "/", not "//" or a scheme).

Also limit redirect chains: a guard that redirects to a route whose guard redirects back is an infinite loop. In my tests, the "no redirect limit" mutant was only detected by a hang/timeout. 25 tests passed.`,
    tags: ['Vue Router', 'History API', 'Open Redirect', 'Navigation Guards'],
  },
  {
    id: 'vue-routecraft-2',
    category: 'Vue',
    question: 'Why are route guards not a security boundary?',
    answer: `Guards run in the browser, which the user controls. They improve **UX** (send an unauthenticated user to login) but anyone can change JavaScript state, call the API directly, or read any code you ship in the bundle.

Real protection is on the **server**: every API endpoint checks authentication and authorisation itself. Treat guards as hints about which screen to show, and assume every request can be forged.`,
    tags: ['Security', 'Authorization', 'Client-side Guards'],
  },
  {
    id: 'dsa-cityscape-1',
    category: 'DSA',
    question: 'Trapping rain water: compare the brute-force, DP and two-pointer solutions.',
    answer: `Water above bar i is min(maxLeft(i), maxRight(i)) - height[i].

- **Brute force:** scan left and right for each bar, O(n^2) time, O(1) space.
- **DP:** precompute prefix-max and suffix-max arrays, O(n) time, O(n) space.
- **Two pointers:** move the pointer with the smaller current max; the water at that side is already determined by that smaller max, so O(n) time and O(1) space.

Measured in Python at n = 1,000,000: DP 0.81 s, two pointers 0.49 s; brute force took 2.5 s at only n = 10,000. All three were checked against each other on 354 tests, including empty, flat, monotonic and valley inputs. Edge detail: the loop condition l < r vs l <= r gives the same result, one of my mutants was equivalent.`,
    tags: ['Two Pointers', 'Dynamic Programming', 'Arrays', 'Trapping Rain Water'],
  },
  {
    id: 'dsa-cityscape-2',
    category: 'DSA',
    question: 'How do you prove the two-pointer rain-water algorithm is correct?',
    answer: `Invariant: left_max is the max of everything left of l and right_max the max of everything right of r. If left_max < right_max, then the water above bar l is decided by left_max alone, because some bar at least as tall as left_max exists on the right side (right_max is larger), so the limiting wall is on the left. Add left_max - height[l] and advance l. The symmetric argument handles the other side.

So each step finalises one bar with certainty, and every bar is finalised once. That is also the template for other "the smaller side decides" two-pointer problems (container with most water).`,
    tags: ['Invariants', 'Proofs', 'Two Pointers'],
  },
  {
    id: 'sd-dripgate-1',
    category: 'System Design',
    question: 'Leaky bucket versus token bucket: what is the difference in behaviour?',
    answer: `**Token bucket:** tokens refill at a steady rate up to a capacity; each request spends one. It **allows bursts** up to the capacity, then limits to the average rate. Good for APIs where short bursts are fine.

**Leaky bucket (as a queue):** requests enter a bounded queue and are released at a **fixed rate**, so the output is smooth. Over capacity they are rejected. Good for protecting a downstream that cannot take bursts.

Implementation notes from my build: the leaky bucket's smoothness test caught a "catch-up burst" bug, where a late wake-up released several items back to back to make up for lost time. I fixed it with a minimum spacing floor. On Windows the OS timer granularity (about 15.6 ms) turned a configured 20 ms drip into about 30 ms, so timing assertions must be platform-aware.`,
    tags: ['Rate Limiting', 'Token Bucket', 'Leaky Bucket'],
  },
  {
    id: 'sd-dripgate-2',
    category: 'System Design',
    question: 'What goes wrong with rate limiters when you run several app instances?',
    answer: `An in-process limiter only limits **its own instance**: with N instances the real limit is N times higher, and a client can be routed to a different instance on each request.

Options: a shared store (Redis) with atomic operations (a Lua script or INCR with expiry) so the check-and-update is a single step; a limiter at the gateway/load balancer; or sticky routing by client key. Trade-offs are one more network hop on every request, the availability of the shared store (decide whether to fail open or fail closed), and clock handling, which is why token buckets usually store a "last refill" time and compute elapsed time instead of using timers.`,
    tags: ['Rate Limiting', 'Distributed Systems', 'Redis'],
  },
  {
    id: 'react-windowpane-1',
    category: 'React & Angular',
    question: 'How does list virtualization work and what did it save in practice?',
    answer: `Render only the rows in (or near) the viewport. A pure function takes scrollTop, the row height, the viewport height and the item count and returns the first and last index plus an overscan margin; a tall spacer element keeps the scrollbar the right size and the visible rows are positioned with an offset. Scroll updates are throttled to once per animation frame.

Measured in real Chrome with 50,000 rows: the naive list created **100,014 DOM nodes**, used about 64 MB of heap and took about 3.2 s to render; the virtualized list used **55 nodes (20 rows)**, about 5 MB and 330 to 580 ms. With 500,000 rows it still held 55 nodes. Scrolling to 50% and to the end showed correct rows with no blank gaps, and a storm of 300 scroll jumps had a median frame of about 6.9 ms.

Caveats: fixed row height is assumed (variable heights need measurement or an estimate cache); browser find-in-page and accessibility (aria-rowcount, focus on off-screen rows) need extra care.`,
    tags: ['Virtualization', 'Performance', 'DOM', 'React'],
  },
  {
    id: 'react-windowpane-2',
    category: 'React & Angular',
    question: 'Why put the windowing maths in a pure function?',
    answer: `The part that is easy to get wrong (off-by-one at the end of the list, overscan clamping, scrollTop past the maximum, empty lists) has no React in it, so it can be tested exhaustively with plain inputs and outputs, no DOM needed. The component then only wires scroll events to it.

One of my mutants, "no scroll clamp", survived until I asserted the **exact** window for a scrollTop past the end; a vague "renders something" test would never catch it. Pure functions plus exact expected values are what make mutation testing effective.`,
    tags: ['Testing', 'Pure Functions', 'Mutation Testing'],
  },
  {
    id: 'dsa-changemaster-1',
    category: 'DSA',
    question: 'Coin change: why does DP work where greedy fails, and how do you reconstruct the coins?',
    answer: `Greedy (always take the biggest coin) fails for coin systems like {1, 3, 4} and amount 6: greedy gives 4+1+1 (3 coins), the optimum is 3+3 (2 coins). Min-coins has **overlapping subproblems and optimal substructure**: best(a) = 1 + min(best(a - c)) over coins c.

Bottom-up table: O(amount x coins) time, O(amount) space. To **reconstruct** the answer, store for each amount which coin gave the minimum (a parent pointer), then walk back from the target. I checked memoised recursion, the table and a BFS oracle against each other (246 tests); one of my own hand-computed expectations (8 coins for 93) was wrong and the oracle caught it.

Return "impossible" explicitly (not infinity leaking out) when no combination exists.`,
    tags: ['Dynamic Programming', 'Coin Change', 'Greedy'],
  },
  {
    id: 'dsa-changemaster-2',
    category: 'DSA',
    question: 'In coin-change counting, why does loop order decide combinations versus permutations?',
    answer: `With the coins in the **outer** loop and amounts in the inner loop, each coin is introduced once, so the order of coins in a sum is fixed and you count **combinations** (1+2 and 2+1 are the same). With amounts in the outer loop and coins in the inner loop, every amount can end with any coin, so different orders are counted separately: **permutations** (compositions).

Same recurrence, swapped loops, different problem. I implemented both (ways and permutations_count) and tested them against brute-force enumeration.`,
    tags: ['Dynamic Programming', 'Counting', 'Combinations'],
  },
  {
    id: 'sd-snowid-1',
    category: 'System Design',
    question: 'How do Snowflake IDs work and what happens if the clock goes backwards?',
    answer: `A 64-bit id packs **41 bits of milliseconds since a custom epoch** (about 69 years), **10 bits of worker id** (1,024 workers) and **12 bits of sequence** (4,096 ids per ms per worker). Ids are roughly time-sorted, unique without coordination, and generated locally. I measured about 730,000 ids/s from one thread.

If the clock moves **backwards** (NTP correction), generating from the old time could repeat ids. The generator remembers the last timestamp and either waits for small regressions or raises an error for large ones. If the sequence overflows within one millisecond, it waits for the next millisecond.

Practical pitfalls: JavaScript numbers lose precision above 2^53, so send ids as **strings** in JSON; worker ids must be unique (in Kubernetes the StatefulSet ordinal is a convenient source) or two nodes will collide.`,
    tags: ['Snowflake', 'Distributed IDs', 'Clock Skew'],
  },
  {
    id: 'sd-snowid-2',
    category: 'System Design',
    question: 'Snowflake ids versus UUIDs versus database auto-increment: how do you choose?',
    answer: `**Auto-increment:** compact and ordered but needs one central writer, leaks business volume, and is awkward to shard or merge.

**UUIDv4:** no coordination at all, but 128 bits and **random**, so inserts scatter across a B-tree index, hurting cache locality and write performance. UUIDv7 fixes that with a time prefix.

**Snowflake:** 64 bits, time-ordered (good index locality), no central writer, but you must **assign unique worker ids** and trust clocks. It also leaks creation time. A reasonable default for high-volume services that need sortable ids; UUIDv7 is the simpler choice when you do not want worker-id management.`,
    tags: ['ID Generation', 'UUID', 'Database Indexes'],
  },
  {
    id: 'react-flowgate-1',
    category: 'React & Angular',
    question: 'Why model UI flows as a state machine instead of booleans like isLoading and isError?',
    answer: `Several booleans allow **impossible combinations** (isLoading and isError both true). A state machine has one current state from a fixed set (idle, submitting, success, error) and a table of which events are allowed in which state, so the impossible cases cannot exist, and a double click on Submit while submitting is simply an event that state ignores.

Mine is a hook over useReducer: the machine is plain data, the transition is a pure function (unknown or disallowed events return the same state), config typos fail at mount, and the entry effect for a state can return a cleanup, which I used to abort the in-flight request when leaving the state or unmounting, so a late response cannot move the machine.

Honest correction: I first asserted "rejected events don't re-render"; React may still call the component once more, so the test now asserts that state is unchanged and effects do not re-run. For nested or parallel states use XState.`,
    tags: ['State Machines', 'useReducer', 'React Hooks'],
  },
  {
    id: 'react-flowgate-2',
    category: 'React & Angular',
    question: 'How do you cancel an in-flight request when a component or state goes away?',
    answer: `Create an **AbortController** when the work starts, pass its signal to fetch, and call abort() in the effect cleanup. Also ignore results whose signal is already aborted, because a promise can resolve between the abort and the check. Without this you get setState on an unmounted component, or a stale response overwriting newer state (a classic race when the user clicks Retry quickly).

In FlowGate the cleanup lives in the "submitting" state's entry effect, so the same rule covers leaving the state and unmounting.`,
    tags: ['AbortController', 'Effects', 'Race Conditions'],
  },
  {
    id: 'dsa-overlaphawk-1',
    category: 'DSA',
    question: 'How does an interval tree find an overlapping interval in O(log n)?',
    answer: `Keep a BST ordered by interval start, and store in every node the **maximum end** in its subtree. To search for any interval overlapping [lo, hi]: if the current node overlaps, return it; otherwise go **left only if left.max_end >= lo** (something on the left can reach lo), else go right. If the left subtree's max end is below lo, nothing there can overlap, so skipping it is safe, and if left can overlap but the current node does not, one of its intervals must; the proof is the classic CLRS argument.

To list **all** overlaps, prune subtrees with max_end < lo and everything right of a node whose start is greater than hi: O(log n + k). Intervals here are closed ([1,3] overlaps [3,5]).

Balance: I used a treap (random priorities with split/merge). Measured with 100,000 intervals: any-overlap about 6 microseconds vs 3.3 ms for a scan.`,
    tags: ['Interval Tree', 'Treap', 'Augmented BST'],
  },
  {
    id: 'dsa-overlaphawk-2',
    category: 'DSA',
    question: 'Why can a test suite pass while a data structure has lost its performance guarantee?',
    answer: `Correctness tests check **answers**, not **work**. In my interval tree, a mutant that removed the max-end pruning still returned correct results (the overlap check filters candidates anyway) but visited O(n) nodes, so every test passed. I only caught it after adding an instrumented counter (visited nodes) and a test asserting a small bound on a 20,000-node tree.

General lesson: for structures whose point is complexity, test the complexity with counters, or with generous-but-meaningful benchmarks, not just outputs.`,
    tags: ['Testing', 'Performance Testing', 'Mutation Testing'],
  },
  {
    id: 'py-backpressure-1',
    category: 'Python',
    question: 'A producer is faster than the consumer. What are your options?',
    answer: `1. **Unbounded queue:** nothing is lost, but depth, latency and memory grow without limit until something falls over. Measured: depth reached 140 and p99 latency about 780 ms in a short run, and it only gets worse.
2. **Bounded queue + blocking put (backpressure):** the producer slows to the consumer's pace. Nothing lost, latency bounded (about 65 ms p99 in my run), but the caller waits and may time out.
3. **Bounded queue + put_nowait (load shedding):** the producer never waits; excess is dropped and counted (131 of 200 dropped, latency about 60 ms).

Choose by what matters: every item must be processed (block), freshness or caller latency matters more (shed, return 429/503), or a mix with priorities. Unbounded is almost never right. Bonus bug I fixed: one failing job used to kill the worker thread and silently stall the queue; failures are now counted and the worker continues.`,
    tags: ['Backpressure', 'Queues', 'Load Shedding', 'Concurrency'],
  },
  {
    id: 'py-backpressure-2',
    category: 'Python',
    question: 'How do you test concurrent code without sleeping and hoping?',
    answer: `Control the interleaving. I used a work function that blocks on an Event until the test releases it, so the test knows exactly which items are being processed and which are queued. That makes assertions exact (3 accepted, 4 dropped) instead of probabilistic. Time is an injected clock, so latency maths is deterministic.

Remaining timing-based tests (the end-to-end comparison) assert only qualitative gaps (unbounded p99 more than 2x the bounded ones) and were run repeatedly to check for flakes. A mutant where shed blocked the producer was only detected as a hang, so tests also need timeouts.`,
    tags: ['Testing', 'Concurrency', 'Determinism'],
  },
  {
    id: 'ng-themeforge-1',
    category: 'React & Angular',
    question: 'How do you implement light/dark/system theming in Angular without a flash of the wrong theme?',
    answer: `Use **CSS variables** keyed on a data-theme attribute on the html element. A root service holds the user's choice in a BehaviorSubject (late subscribers get the current value), resolves "system" through matchMedia('(prefers-color-scheme: dark)') and listens for live OS changes, writes the attribute and color-scheme through **Renderer2**, and persists to localStorage (ignoring tampered values and tolerating storage that throws).

The **flash of unstyled content (FOUC)** happens because Angular boots after first paint. The fix is a tiny inline script in index.html that reads the stored choice and sets data-theme before first paint. I verified in real Chrome with all JavaScript bundles blocked: the inline script alone gave a dark background for an OS-dark user. The downside is that the script duplicates the resolution rule, so the two must be kept in sync.`,
    tags: ['Angular', 'Theming', 'CSS Variables', 'FOUC'],
  },
  {
    id: 'ng-themeforge-2',
    category: 'React & Angular',
    question: 'Why inject storage and matchMedia instead of using window directly?',
    answer: `Tokens like THEME_STORAGE and MATCH_MEDIA make the service **testable** (fake storage, a fake MediaQueryList that I can flip) and **safe**: reading localStorage can throw (blocked cookies, private mode), and window does not exist during server rendering. A null storage or a throwing one simply means "not persisted", never a crash.

It is also what allowed me to test live OS changes and listener cleanup on destroy deterministically, and to kill mutants such as "listener never removed".`,
    tags: ['Dependency Injection', 'Testability', 'Angular'],
  },
  {
    id: 'dsa-discountzone-1',
    category: 'DSA',
    question: 'How does lazy propagation make range-update plus range-sum O(log n)?',
    answer: `A segment tree stores the sum of each segment. A range add that fully covers a node updates that node's sum (add delta x length) and stores the delta in a **lazy tag**, instead of walking down to every leaf. The tag means "my children still owe this update". Before descending through a node for any later operation, **push** the tag to its two children and clear it.

Typical bugs: forgetting to push before descending (stale children), overwriting the tag instead of accumulating, not clearing it after pushing, and forgetting to multiply by segment length. Each was a mutant I wrote and the tests (73, including 60 random runs against a naive list) caught all seven.

Measured: for n = 100,000 and 500 mixed operations, 39x faster than the naive list; at n = 1,000 the tree was actually 0.6x (slower), because Python recursion overhead beats C-level list slicing on small inputs.`,
    tags: ['Segment Tree', 'Lazy Propagation', 'Range Queries'],
  },
  {
    id: 'dsa-discountzone-2',
    category: 'DSA',
    question: 'Segment tree, Fenwick tree or prefix sums: how do you choose?',
    answer: `**Prefix sums:** static array, O(1) range sum, O(n) per update.
**Fenwick (BIT):** point update and prefix/range sum in O(log n), tiny code; range update with range sum needs two BITs.
**Segment tree:** the general tool: range update (with lazy), range min/max, custom merges; more code and memory (about 4n).

If updates are rare, prefix sums rebuilt occasionally can win. If you only need point update plus range sum, a Fenwick tree is simpler. Use the segment tree when the operation is not just a sum or when you need range updates with queries.`,
    tags: ['Segment Tree', 'Fenwick Tree', 'Data Structures'],
  },
  {
    id: 'sd-pulsefeed-1',
    category: 'System Design',
    question: 'How does Server-Sent Events handle reconnects and missed messages?',
    answer: `The server tags each event with id:. When the connection drops, the browser's EventSource **reconnects automatically** (after the retry: delay the server suggests) and sends the last id it saw in the **Last-Event-ID** header. The server replays everything after that id from a bounded ring buffer, registering the live subscription in the same synchronous step so nothing is lost or duplicated between replay and live.

If the client's id is older than the buffer, the server sends a resync event (with no id, so it does not move the resume point) and the client should refetch state. I verified in real Chrome: with the network emulated offline, an event was published, then the network returned, EventSource reconnected by itself and the missed event appeared.

Limits: ids reset if the server restarts (needs persistent ids), and multiple server instances need a shared fan-out (Redis or similar).`,
    tags: ['SSE', 'Last-Event-ID', 'Streaming', 'Reconnection'],
  },
  {
    id: 'sd-pulsefeed-2',
    category: 'System Design',
    question: 'SSE versus WebSockets versus polling: what are the trade-offs, and how do you protect an SSE server?',
    answer: `**SSE:** one-way server to client over plain HTTP, built-in reconnect and resume, works through most proxies, text only, about 6 connections per browser per domain on HTTP/1.1 (not an issue on HTTP/2). **WebSocket:** two-way and binary, but you build reconnection, resume and heartbeats yourself, and some proxies are hostile. **Polling:** simplest, but wasteful and slow.

Protecting the server: a **heartbeat** comment so idle connections are not closed by proxies, a **bounded queue per subscriber** (a slow client is dropped, so memory stays bounded), a subscriber **cap** (503), payload size limits, authenticated publishing, and newline handling so payloads cannot inject extra fields or fake events (multi-line data becomes multiple data: lines). Native EventSource cannot set headers, so authentication of the stream itself needs cookies or a signed token in the URL.`,
    tags: ['SSE', 'WebSocket', 'Security', 'Backpressure'],
  },
  {
    id: 'sd-miniredis-1',
    category: 'System Design',
    question: 'How does the Redis wire protocol (RESP) work, and what must a server do about TCP fragmentation and pipelining?',
    answer: `RESP2 commands are arrays of bulk strings: *3\\r\\n$3\\r\\nSET\\r\\n$1\\r\\nk\\r\\n$1\\r\\nv\\r\\n. Replies start with +OK (simple string), -ERR (error), :n (integer), $len (bulk, $-1 for null) or *n (array).

TCP is a **byte stream**, not messages: one read can hold half a command, or ten. The parser therefore returns "incomplete" until a whole command is buffered, and a loop drains every complete command in the buffer (**pipelining**) and answers in order. I tested the parser at every possible split point and by dribbling 3 bytes at a time over a real socket.

Because the server is single-threaded per event loop, each command runs to completion, which is why INCR and SET NX are atomic. Defensive limits (max 1,024 arguments, 1 MB per value, header length, buffered bytes per connection) stop a hostile client from exhausting memory.`,
    tags: ['Redis', 'RESP', 'TCP', 'Pipelining'],
  },
  {
    id: 'sd-miniredis-2',
    category: 'System Design',
    question: 'How does Redis expire keys, and why does it need both lazy and active expiry?',
    answer: `**Lazy expiry:** a key is checked when it is accessed; if its deadline passed, delete it and answer "missing". Cheap and exact, but a key nobody reads would sit in memory forever.

**Active expiry:** periodically sample a few keys that have a TTL and delete the expired ones; if more than 25% of the sample was expired, repeat immediately. This bounds memory without scanning everything.

I implemented both with an injectable clock. A test caught that my first single-round sweep was too weak (it removed only about 20 keys per cycle when hundreds were expired). Compatibility check: the official redis-py client (ping, set with nx/ex, ttl, incr, delete, pipeline without transactions) worked against my server. Not implemented: MULTI/EXEC, general Lua, pub/sub, other types.`,
    tags: ['Redis', 'TTL', 'Expiry', 'Memory'],
  },
  {
    id: 'dsa-indexcraft-1',
    category: 'DSA',
    question: 'Why do databases use B-Trees instead of binary search trees?',
    answer: `A disk or page read costs far more than comparing keys, so the goal is **fewest page reads per lookup**. A B-Tree node holds many keys (a node is sized to a page), so the fan-out is large and the tree is very shallow. Measured with my implementation: 1,000,000 keys give a height of 4 with minimum degree 50 and 3 with degree 200, versus about 20 levels for a balanced binary tree.

All leaves are at the same depth and every non-root node keeps at least t-1 keys, so lookups are O(log n) with a big base. Insert uses **proactive splitting**: split any full node on the way down, so one top-down pass suffices; only a root split grows the tree, by one level.`,
    tags: ['B-Tree', 'Database Indexes', 'Disk I/O'],
  },
  {
    id: 'dsa-indexcraft-2',
    category: 'DSA',
    question: 'What invariants should a B-Tree test check after every insert?',
    answer: `Write a validate() that asserts: each node has at most 2t-1 keys and (except the root) at least t-1; keys inside a node are strictly sorted; every key lies inside the range set by its parent's separators; an internal node with k keys has k+1 children; all leaves are at the same depth; and the stored size matches the number of keys. Then call it after **every** insert in many random and sorted orders, and compare contents with a dict oracle.

Also test the checker itself: I corrupted a node on purpose and confirmed validate() raises. What I did not build: delete (borrow and merge), B+Tree leaf links and disk persistence.`,
    tags: ['Invariants', 'B-Tree', 'Testing'],
  },
  {
    id: 'sd-queuescale-1',
    category: 'System Design',
    question: 'How do you autoscale queue workers, and how do you stop the autoscaler from flapping?',
    answer: `Size the pool from **queue depth**: desired = ceil(depth / messages_per_worker), the same idea as the Kubernetes HPA formula, clamped to min and max. Flapping comes from noisy input, so add guard rails: a **tolerance band** (do nothing within about 10% of target), a **step cap** on scale-up, and a **scale-down stabilization window** (shrink only to the highest recommendation of the last N seconds, as HPA does). My flapping test, with the load alternating every tick, caused at most 4 changes in 120 ticks.

If the metric source is down, **do not assume the queue is empty**: keep the current size. In simulation (burst of 400 msg/s on a 20 msg/s base) the autoscaler drained the queue using about 27% of the worker-seconds of a static peak-sized pool, but the backlog still peaked at 6,075 because new workers take time to boot.

Not verified: no Kubernetes or Redis was available, so the kubectl and Redis parts were only tested with fakes. In production, KEDA does this natively.`,
    tags: ['Autoscaling', 'Kubernetes', 'HPA', 'Queues'],
  },
  {
    id: 'sd-queuescale-2',
    category: 'System Design',
    question: 'What should you worry about when a controller shells out to kubectl or an API to scale things?',
    answer: `**Injection:** build the command as an argument list (never through a shell) and validate names against Kubernetes naming rules; I tested hostile names like "a;rm -rf /" and flag-like values. **Least privilege:** the controller's role may only update deployments/scale for the one deployment, not the whole namespace. **Failure handling:** a timeout on the call, count errors, and leave the recorded state unchanged if the call failed. **Safe default:** dry-run mode that only prints what it would do, with an explicit flag to apply. And scale-down must be graceful: workers should finish the current job on SIGTERM.`,
    tags: ['Security', 'Least Privilege', 'Kubernetes'],
  },
  {
    id: 'vue-directivekit-1',
    category: 'Vue',
    question: 'How would you write a robust v-click-outside directive?',
    answer: `Listen on **document in the capture phase**, so a component that calls stopPropagation() cannot hide outside clicks. Decide "inside" with **event.composedPath()**, computed at dispatch time, instead of el.contains(target), because another handler may have removed the clicked node by then. Use pointerdown rather than click so it also works for touch and closes before focus moves. Always call the **latest** handler (update it in the updated hook instead of re-adding listeners), ignore a non-function value, and clean up in unmounted, including the case where it unmounts before it armed itself.

All of these have tests in jsdom, and I confirmed in real Chrome that the menu stays open after the opening click and after a click inside, and closes on an outside click.`,
    tags: ['Vue Directives', 'Event Handling', 'Capture Phase'],
  },
  {
    id: 'vue-directivekit-2',
    category: 'Vue',
    question: 'Is a v-permission directive a security feature?',
    answer: `No. It is UX. The markup and the data stay in the browser, and anyone can edit the store or call the API directly. Every protected action must be checked on the server.

Implementation lesson from my build: my first version **removed** the element and left a comment placeholder. That broke Vue itself: when the element was later removed or swapped by v-if, Vue looked up el.parentNode, found null and threw. A directive must not detach a node that Vue owns. The directive now hides the element and makes it inert (hidden, display none, inert, aria-hidden), and restores the original attributes when permission is granted. For markup that must not exist in the DOM at all, use v-if with a can() helper.`,
    tags: ['Authorization', 'Vue Directives', 'Security'],
  },
  {
    id: 'dsa-nearme-1',
    category: 'DSA',
    question: 'How does a KD-tree find the k nearest neighbours, and why does it stop working in high dimensions?',
    answer: `Build by splitting on the median along cycling axes. To query, descend toward the query point, keep the best k in a max-heap, and on the way back **visit the far side only if the splitting plane is closer than the current k-th best distance**; that pruning is what makes it fast.

Measured (2-D, k = 5): 100,000 points, 0.09 ms per query versus 123 ms for brute force (about 1,300x), visiting about 38 nodes. But the fraction of nodes visited grows with dimension: 0.3% in 2-D, 20% in 8-D and **99.8% in 16-D**, where the tree is just a slow linear scan (the curse of dimensionality). For high dimensions use approximate methods (HNSW, LSH).`,
    tags: ['KD-Tree', 'Nearest Neighbour', 'Curse of Dimensionality'],
  },
  {
    id: 'dsa-nearme-2',
    category: 'DSA',
    question: 'Why not just put latitude and longitude into a 2-D KD-tree?',
    answer: `Because lat/lon space is not Euclidean. Longitude wraps at the date line (-179.5 and +179.5 are close on Earth but far in coordinates), and a degree of longitude shrinks towards the poles. In my tests, raw coordinates made Honolulu look closer than Fiji for a point just west of the date line.

Fix: convert each point to **3-D unit-sphere coordinates**. Straight-line (chord) distance then ranks neighbours exactly like great-circle distance, with no wrap-around, and you convert the chord back to kilometres at the end (checked against haversine). Earth is treated as a sphere, so there is up to about 0.5% error compared with the real ellipsoid.`,
    tags: ['Geospatial', 'Haversine', 'KD-Tree'],
  },
  {
    id: 'sd-cronlock-1',
    category: 'System Design',
    question: 'Why is SET key value NX PX atomic, and why is "check, then set" broken?',
    answer: `With "if not EXISTS then SET" two replicas can both see "not locked" before either writes, and both proceed. SET ... NX does the check and the write as **one command**, and Redis executes commands one at a time, so exactly one caller gets OK. My test had 20 threads racing for one key, 15 rounds, and there was always exactly one winner; a check-then-set mutant was caught.

Add an expiry (PX), because a crashed holder cannot unlock; the TTL is the self-healing. It must be longer than the job's normal runtime and shorter than the cycle. A lock with no useful expiry ran the job once and then never again in my simulation.`,
    tags: ['Distributed Locks', 'Redis', 'Atomicity', 'TTL'],
  },
  {
    id: 'sd-cronlock-2',
    category: 'System Design',
    question: 'What can still go wrong with a Redis lock for scheduled jobs?',
    answer: `1. **Late release deletes someone else's lock:** if A's job outlives its TTL and B takes over, A's plain DEL removes B's lock. Release with a **Lua compare-and-delete** on a per-attempt token (tested: safe release left B alone, plain DEL let a third replica in).
2. **Release-after-job lets laggards re-run it:** if replicas' timers differ by more than the job's duration, a replica that fires after the release takes the lock again; my simulation showed the job running twice or more per cycle. Fix: do not release (let the TTL cover the window), or use one key per scheduled slot.
3. **Slot id from a jittered clock:** it split a window in my first version; use the nominal slot.
4. **Job longer than the TTL:** two executions overlap. Use a fencing token checked by the resource, or renew the lock.
5. **Crash loses that cycle's run** (at-most-once).

Beyond one Redis: Redlock has well-known criticisms; for correctness-critical work use consensus (etcd, ZooKeeper) or a DB row. Alternatives: Kubernetes leader election or a single scheduler service.`,
    tags: ['Distributed Locks', 'Fencing', 'Redlock', 'Cron'],
  },
  {
    id: 'ng-formflow-1',
    category: 'React & Angular',
    question: 'How do you build a multi-step Angular form with shared state, without NgRx?',
    answer: `A root service holds the draft in a **signal**; updateStep merges and sanitises partial data and persists it. Each step is its own Reactive Form that **patches its initial values from the service** and **pushes changes back** (so partial drafts survive a refresh), keeping validation local. Validation lives in pure functions shared by the forms, the guards and submit().

**Route guards** (CanActivateFn) send a directly typed URL back to the first incomplete step; hiding the Next button does not stop that. Guards run on navigation only, so submit() re-validates too. I tested this in Chrome headless (23 tests) and in a real browser: typing #/step/3 on a fresh start lands on step 1, a refresh restores the draft, and editing in a second tab updated the first through the storage event.

Reach for NgRx when many state slices interact, you need devtools or time travel, or a large team needs an enforced pattern, not for any shared state.`,
    tags: ['Angular', 'Signals', 'Reactive Forms', 'Route Guards'],
  },
  {
    id: 'ng-formflow-2',
    category: 'React & Angular',
    question: 'What are the risks of persisting a form draft in localStorage?',
    answer: `The stored JSON is **untrusted**: the user or another script can edit it, so parse it defensively and sanitise types and lengths (junk falls back to an empty draft). Storage can throw (private mode, quota), so persist inside try/catch and keep working in memory. It is plain text and readable by any script on the origin, so do not store secrets or sensitive personal data, or consider not persisting those fields.

Clear it on **successful** submit only, so a failed submit keeps the draft. Across tabs use the storage event (last write wins) and decide about conflicts. If the draft must follow the user across devices, a draft API is the right trade-off despite the network round trip.`,
    tags: ['localStorage', 'Security', 'Persistence'],
  },
  {
    id: 'dsa-inversion-1',
    category: 'DSA',
    question: 'How do you count inversions in O(n log n)?',
    answer: `Augment merge sort. While merging sorted left and right halves, if the next element comes from the **right** half before the remaining left elements, it is smaller than **all** remaining left elements (the left half is sorted), so add (left length - i) to the count in O(1) instead of counting pairs one at a time. On equal values take the left one first, because equal pairs are not inversions (strict >).

I tested against brute force on all 120 permutations of 5 and on random arrays with many duplicates, plus a 300,000-element reversed array whose answer must be exactly n(n-1)/2. Measured: n = 10,000 took 4.8 s brute force versus 0.03 s; n = 1,000,000 took about 5.8 s. The bottom-up (iterative) version avoids recursion limits. A Fenwick tree over compressed ranks is the other classic way.`,
    tags: ['Merge Sort', 'Inversions', 'Divide and Conquer'],
  },
  {
    id: 'dsa-inversion-2',
    category: 'DSA',
    question: 'How are inversions related to minimum adjacent swaps and to ranking correlation?',
    answer: `Each swap of two adjacent elements fixes exactly one inversion, and a sorted array has none, so the minimum number of adjacent swaps to sort an array **equals** its inversion count (I confirmed it against a bubble-sort swap counter).

For two rankings of the same items, relabel the items by their position in the second ranking and count inversions of the first: that is the **Kendall tau distance**, the number of pairs the rankings disagree on. The correlation is 1 - 2d / (n(n-1)/2), which is +1 for identical and -1 for reversed rankings. Counts can exceed 32 bits (about 5 x 10^11 for a million items), a classic overflow bug in languages with fixed-size ints.`,
    tags: ['Kendall Tau', 'Ranking', 'Inversions'],
  },
  {
    id: 'sd-edgecache-1',
    category: 'System Design',
    question: 'How does stale-while-revalidate keep a CDN edge fast without serving data forever?',
    answer: `The edge keeps each entry with two clocks: a **TTL** (fresh) and a longer **stale window**. Inside the TTL it answers from cache. Inside the stale window it still answers instantly from cache but starts **one** background refresh. Past the stale window it behaves like a miss.

A bug I hit: a burst of stale hits each started its own refresh, so the origin saw a stampede right when the entry expired. The fix was a per-key "refreshing" set so only the first stale hit refreshes. With request coalescing for plain misses as well (50 concurrent requests produced one origin fetch in a test), a 1 000-request run over three edge processes reached an 89.9% hit ratio.

**Not verified:** this is my own cache process, not a real CDN, so there is no geographic distribution or purge propagation.`,
    tags: ['CDN', 'Cache', 'Stale-While-Revalidate', 'Request Coalescing'],
  },
  {
    id: 'sd-edgecache-2',
    category: 'System Design',
    question: 'What is a cache stampede and how do you stop it?',
    answer: `A stampede is many requests missing the same key at once and all going to the origin. The origin sees a spike exactly when it is least able to take it (the hot key just expired).

Defences, cheapest first: **coalesce** concurrent misses so one request fetches and the others wait for its result; serve **stale** while one refresh runs; add **jitter** to TTLs so keys do not expire together. I tested coalescing by firing 50 concurrent requests at an empty cache and counting origin calls (one); if the origin fails, every waiter gets the error and it is not cached.`,
    tags: ['Stampede', 'Coalescing', 'TTL Jitter'],
  },
  {
    id: 'py-eventbus-1',
    category: 'Python',
    question: 'How do you let one event bus call both sync and async handlers safely?',
    answer: `Decide per handler at registration time with inspect.iscoroutinefunction, not at publish time. Sync handlers are called directly; coroutine handlers are awaited (or gathered) when publishing from async code.

Decisions that mattered in my version: a raising handler is logged and recorded in bus.errors while the rest still run (but CancelledError is never swallowed), handlers run by priority and then registration order, and coroutine handlers run concurrently (two 50 ms handlers finished in under 90 ms). 20 tests and 13 hand-made mutants.

**Limit:** a sync publish from inside a running loop can only schedule coroutine handlers, not wait for them; and callable objects whose __call__ is async are not detected.`,
    tags: ['Pub/Sub', 'asyncio', 'Decorators'],
  },
  {
    id: 'py-eventbus-2',
    category: 'Python',
    question: 'Why use a decorator to register event handlers, and what are its pitfalls?',
    answer: `A decorator keeps the subscription next to the function it belongs to, so reading the handler tells you what triggers it. The decorator must return the original function unchanged (or wrap it with functools.wraps) so tests can still call it directly.

In my bus the decorator returns the original function, so handlers stay directly callable in tests. Pitfalls: registration happens at import time, so a handler in a module nobody imports never subscribes; a global bus makes tests leak into each other (give each test its own); and decorating a method registers the unbound function, not a bound instance.`,
    tags: ['Decorators', 'Import Time', 'Testing'],
  },
  {
    id: 'dsa-wordweave-1',
    category: 'DSA',
    question: 'Word Break: how do you go from brute force to an efficient solution?',
    answer: `Brute force tries every prefix that is a word and recurses on the rest, which is exponential because the same suffix is solved many times. Memoise on the **start index** (O(n) states), or run a bottom-up table where dp[i] means the first i characters can be segmented.

A bug that hung my tests: the inner loop sliced to the end of the string for every index. Bounding the inner loop by the **longest word length** fixed it. A Trie lets you stop extending a prefix as soon as it matches no word. Word Break II (all segmentations) needs the memo to store lists, and the output itself can be exponential. 81 tests, and 10 of 10 mutants were caught.`,
    tags: ['Dynamic Programming', 'Trie', 'Memoization'],
  },
  {
    id: 'dsa-wordweave-2',
    category: 'DSA',
    question: 'When is a Trie better than a hash set for the Word Break dictionary?',
    answer: `A hash set answers "is this exact string a word" in O(length) after hashing, but you must test every prefix separately. A Trie walks one character at a time and **stops the moment no word has that prefix**, so scanning a start position costs at most the longest word. With a hash set you get the same bound only if you also cap by the longest word length.

The Trie costs more memory per word and more code. I kept both and benchmarked: for a small dictionary the set plus a length cap was as fast and simpler.`,
    tags: ['Trie', 'Hash Set', 'Trade-offs'],
  },
  {
    id: 'sd-merkle-1',
    category: 'System Design',
    question: 'How does a Merkle tree make replica anti-entropy cheap?',
    answer: `Each replica hashes its keys into buckets, then builds a tree of hashes over the buckets. Two replicas compare **root hashes**: equal means in sync, done. If different, compare children and descend only into the subtrees whose hashes differ, until they reach the differing buckets and exchange just those keys.

My demo with 64 buckets did 588 hash comparisons to find the differences against 4 000 for comparing every key, and the gap grows with the data size. A mutation check (14 mutants) found one real gap: my test for ambiguous key concatenation used strings that JSON quotes already disambiguated, so I replaced it with {"a2":1} versus {"a":21}.`,
    tags: ['Merkle Tree', 'Anti-Entropy', 'Replication'],
  },
  {
    id: 'sd-merkle-2',
    category: 'System Design',
    question: 'Why length-prefix or canonicalise values before hashing them for sync?',
    answer: `If you hash by simply concatenating key and value, different pairs can produce the same bytes (key "a2" with value 1 versus key "a" with value 21), so two replicas that really differ look identical and never repair. Canonical encoding (sorted keys, fixed separators, length prefixes) removes the ambiguity.

I found this by mutation: deleting the length prefix survived my first test, which used pairs JSON happened to separate. After switching to the colliding pair the mutant died.`,
    tags: ['Hashing', 'Canonicalisation', 'Testing'],
  },
  {
    id: 'vue-localeforge-1',
    category: 'Vue',
    question: 'How do you implement pluralisation and lazy-loaded locales in a Vue i18n layer?',
    answer: `Use Intl.PluralRules for the category (English has one and other; Hindi and many others differ) and store message variants per category rather than "if count is 1". Load each locale as a separate dynamic import so a user downloads only the language they use.

I verified the lazy part with a real vite build: en and hi came out as separate chunks. 27 vitest tests and 16 mutants (all caught) cover fallback to the default locale, missing keys and plural rules.

**Not verified:** only English and Hindi were tested, so languages with more than two plural categories (such as Arabic) are covered by the Intl API, not by my tests.`,
    tags: ['i18n', 'Intl.PluralRules', 'Code Splitting'],
  },
  {
    id: 'vue-localeforge-2',
    category: 'Vue',
    question: 'What should happen when a translation key is missing?',
    answer: `Fall back through a chain (requested locale, then its base language, then the default), and as a last resort return the key itself so the gap is visible instead of blank. In development log each miss once so it is noticed.

One bug class I tested for: using an object's constructor.name or prototype keys as message keys, so a key like "constructor" returned a function. Lookups must use own properties only.`,
    tags: ['i18n', 'Fallback', 'Security'],
  },
  {
    id: 'dsa-closestpair-1',
    category: 'DSA',
    question: 'How does divide and conquer find the closest pair of points in O(n log n)?',
    answer: `Sort by x, split at the median, solve each half, and let d be the smaller of the two answers. Only points within d of the dividing line can form a closer cross pair. Sort that strip by y and compare each point with the next few (a point has at most a constant number of neighbours within d in the strip), so the merge is linear.

My honest note: re-sorting the strip at every level makes my version O(n log² n); carrying a y-sorted list through the recursion gives true O(n log n). Measured: brute force took 27 s at n = 10 000 against 68 ms. 76 tests, 12 mutants caught.`,
    tags: ['Divide and Conquer', 'Computational Geometry'],
  },
  {
    id: 'dsa-closestpair-2',
    category: 'DSA',
    question: 'Which edge cases break a closest-pair implementation?',
    answer: `Duplicate points (distance 0, which must be returned immediately), many points sharing an x coordinate (the median split must still make progress), all points collinear, exactly two or three points (use brute force as the base case), and the strip check using < versus <= on the distance. I compared against brute force on random and degenerate sets, and survivors in mutation testing pushed me to add duplicate-point and lookahead tests.`,
    tags: ['Edge Cases', 'Testing'],
  },
  {
    id: 'sd-zerodowntime-1',
    category: 'System Design',
    question: 'How do you change a database column with zero downtime?',
    answer: `Use **expand, migrate, contract**. Expand: add the new column or table (nullable, no locks that block writes) and deploy code that writes both old and new. Migrate: backfill old rows in small batches. Contract: switch reads to the new column, then remove the old one in a later release.

At every step old and new application versions must both work. I simulated it with three app instances sharing one SQLite database while worker threads kept writing and reading back through different versions: 0 failures across every phase (about 650 operations, a backfill of 19 962 rows in batches of 1 000), plus negative controls that do the unsafe single-step change and show it breaks. 19 tests, 13 mutants all detected.

**Not verified:** Postgres or MySQL (lock modes, ALTER cost, replication lag), and any production-sized table.`,
    tags: ['Migrations', 'Expand/Contract', 'Zero Downtime'],
  },
  {
    id: 'sd-zerodowntime-2',
    category: 'System Design',
    question: 'Why backfill in batches with pauses instead of one UPDATE?',
    answer: `One huge UPDATE holds locks and bloats the write-ahead log, so it blocks live traffic and can lag replicas. Small batches by primary-key range keep each transaction short, can be resumed after a crash, and can sleep between batches to protect latency.

In my backfill the UPDATE is guarded by "full_name IS NULL" so it is idempotent and never overwrites a newer value; removing that guard makes the loop run forever, which my mutation runner reported as a hang. A weak test of mine ("it did not pause") also passed with the pause removed, so I replaced it with one that records the sleep calls.`,
    tags: ['Backfill', 'Batching', 'Replication Lag'],
  },
  {
    id: 'react-treeview-1',
    category: 'React & Angular',
    question: 'How do you render a 5 000-node tree in React without freezing?',
    answer: `Flatten the visible nodes (respecting which folders are expanded) into one list and **virtualise** it: render only the rows in the scroll window plus a small overscan, inside a spacer that has the full height.

Checked in real Chrome with puppeteer: 5 000 nodes produced 23 DOM rows, there were no gaps while scrolling, and clicking a folder did not move the list. 36 tests and 22 mutants (all caught).`,
    tags: ['Virtualization', 'Performance', 'React'],
  },
  {
    id: 'react-treeview-2',
    category: 'React & Angular',
    question: 'How should expand/collapse state be stored in a virtualised tree?',
    answer: `Keep a set of expanded **ids**, not booleans on node objects, and derive the flat visible list from the tree plus that set. Then data changes do not lose expansion state, and the render function stays a pure function of props and state. A mutation that let a file id enter the expanded set was missed by my first tests, so I added a test for it.`,
    tags: ['State', 'Derived Data'],
  },
  {
    id: 'dsa-seatsolver-1',
    category: 'DSA',
    question: 'How does the bitmask N-Queens solver work and why is it fast?',
    answer: `Three integers record the occupied columns and the two diagonals. For each row, the free squares are the bits not set in (cols | diag1 | diag2). Take the lowest set bit, place a queen, shift the diagonal masks by one, and recurse. No arrays are scanned, so each placement is a handful of integer operations.

The counts match the known sequence (for example 92 for n = 8) in my tests, and 15 mutants were caught.`,
    tags: ['Backtracking', 'Bitmask', 'N-Queens'],
  },
  {
    id: 'dsa-seatsolver-2',
    category: 'DSA',
    question: 'How do you use symmetry to halve the N-Queens search?',
    answer: `A solution and its mirror image across the vertical axis are both solutions, so you only place the first-row queen in the left half and double the result, handling the middle column separately when n is odd. Verify it by comparing against the unrestricted count.`,
    tags: ['Symmetry', 'Pruning'],
  },
  {
    id: 'sd-fanout-1',
    category: 'System Design',
    question: 'How does a BFF call several services without one slow service ruining the page?',
    answer: `Call them **concurrently**, give each call its own **timeout**, and cap concurrency per downstream with a **bulkhead** (a semaphore), so one slow service cannot use every worker. Return partial results with a marker for the pieces that failed.

Measured on my demo: concurrent median 315 ms against 533 ms sequential. 18 tests, 12 mutants all caught. I replaced a hack that read a semaphore's private value with a locked() check.`,
    tags: ['BFF', 'Timeouts', 'Bulkhead', 'Fan-out'],
  },
  {
    id: 'sd-fanout-2',
    category: 'System Design',
    question: 'Why set a timeout per downstream call rather than one for the whole request?',
    answer: `One overall timeout cannot tell which dependency is slow and wastes the budget on whichever is first in line. Per-call timeouts let the fast calls succeed and the slow call degrade on its own, and they should add up to less than the caller's own deadline.`,
    tags: ['Timeouts', 'Resilience'],
  },
  {
    id: 'ang-ratestar-1',
    category: 'React & Angular',
    question: 'How do you build a form control in Angular with ControlValueAccessor?',
    answer: `Provide the component as NG_VALUE_ACCESSOR and implement writeValue (model to view), registerOnChange and registerOnTouched (view to model), and setDisabledState. Also implement Validator when the control has its own rules (a rating of 0 may be invalid when required).

I ran 24 Karma tests in real Chrome 158 and 21 mutants; the one survivor (clamping the displayed star count) was equivalent. A real gap the mutation run found: hovering while disabled must not change the preview.`,
    tags: ['Angular', 'ControlValueAccessor', 'Forms'],
  },
  {
    id: 'ang-ratestar-2',
    category: 'React & Angular',
    question: 'What accessibility does a star-rating control need?',
    answer: `Expose it as a radio group (role radiogroup with radio children) or a slider, make it keyboard operable (arrow keys change the value, Home and End jump), show focus, give each option a label such as "3 of 5 stars", and do not rely on colour alone. Disabled and read-only states must be conveyed to assistive tech.`,
    tags: ['Accessibility', 'ARIA'],
  },
  {
    id: 'dsa-chainoptimizer-1',
    category: 'DSA',
    question: 'How does the matrix-chain DP find the cheapest multiplication order?',
    answer: `Let cost[i][j] be the cheapest way to multiply matrices i through j. Try every split point k between them: cost[i][k] + cost[k+1][j] + (rows of i) × (shared dimension at k) × (columns of j), and take the minimum. Fill the table by increasing chain length. It is O(n³) time and O(n²) space, and recording the best k per cell lets you print the parenthesisation.

I found the plan's example answer of 10,500 does not match its own dimensions; my checked value is 27,000. Knuth's optimisation does not apply to this problem (the quadrangle inequality does not hold), which I showed with a counterexample. 94 tests, 14 of 15 mutants caught, the other equivalent.`,
    tags: ['Dynamic Programming', 'Interval DP', 'Matrix Chain'],
  },
  {
    id: 'dsa-chainoptimizer-2',
    category: 'DSA',
    question: 'Why does the order of matrix multiplication matter if the result is the same?',
    answer: `Multiplication is associative, so the result is identical, but the number of scalar multiplications differs hugely. For dimensions 10×100, 100×5 and 5×50, doing the first pair first costs 5 000 + 2 500 = 7 500 scalar multiplications, the other order costs 25 000 + 50 000 = 75 000. The DP finds the minimum without trying every parenthesisation (which grows as Catalan numbers).`,
    tags: ['Matrix Chain', 'Cost Model'],
  },
  {
    id: 'sd-cachewave-1',
    category: 'System Design',
    question: 'How do you invalidate local caches across instances with Redis Pub/Sub?',
    answer: `On a write, update the source of truth, then PUBLISH an invalidation message (key plus a version stamp). Every instance subscribes and drops or updates its local entry, and ignores messages whose version is older than what it holds.

Pub/Sub is at-most-once with no replay, so an instance that was disconnected misses messages. redis-py reconnects and resubscribes silently, so I detected it with register_connect_callback (a bound method, because it is held weakly) and cleared the local cache on reconnect. 25 tests, 18 mutants (1 equivalent survivor). Tested against my own MiniRedis, **not** real Redis.`,
    tags: ['Redis', 'Pub/Sub', 'Cache Invalidation'],
  },
  {
    id: 'sd-cachewave-2',
    category: 'System Design',
    question: 'Why add a TTL even when you have pub/sub invalidation?',
    answer: `Pub/Sub can lose messages (a disconnect, a slow subscriber dropped, a bug). A TTL bounds how long any entry can stay wrong, so invalidation messages are an optimisation for freshness and the TTL is the safety net.`,
    tags: ['TTL', 'Eventual Consistency'],
  },
  {
    id: 'py-configforge-1',
    category: 'Python',
    question: 'How should layered configuration (defaults, file, env, CLI) be merged?',
    answer: `Fix an explicit precedence (defaults, then file, then environment, then CLI) and let one merge function alone decide it; keep the sources dumb (they only read). Coerce types in one place, and validate the final result with errors that name the key, the layer and the value. In my version a secret such as the database password is **refused if it comes from the YAML file** (files get committed) and is hidden from repr. 61 tests and 17 mutants, all caught.

**Not verified:** nested or list settings, and Windows environment-variable case rules.`,
    tags: ['Configuration', 'Validation', '12-Factor'],
  },
  {
    id: 'py-configforge-2',
    category: 'Python',
    question: 'Why validate configuration at startup instead of when a value is first used?',
    answer: `A typo discovered an hour into a run, or only on a rarely used code path, is a production incident. Validating everything at startup fails fast with a full list of problems and keeps the rest of the code free of defensive parsing.`,
    tags: ['Fail Fast', 'Validation'],
  },
  {
    id: 'dsa-ipweaver-1',
    category: 'DSA',
    question: 'How do you generate all valid IPv4 addresses from a digit string?',
    answer: `Backtrack: choose 1 to 3 digits for each of four parts, rejecting a part if it has a leading zero (unless it is exactly "0") or is greater than 255, and prune when the remaining digits cannot fill the remaining parts (between one and three per part). The search space is tiny (at most 3⁴ splits). 126 tests (boundary tables for 255/256, leading zeros, unicode digits, signs and spaces, random strings and an exhaustive check) and 16 mutants (3 equivalent survivors).`,
    tags: ['Backtracking', 'Strings', 'Pruning'],
  },
  {
    id: 'dsa-ipweaver-2',
    category: 'DSA',
    question: 'Why is IP validation full of off-by-one traps?',
    answer: `Leading zeros ("01" is invalid but "0" is fine), values of exactly 255 versus 256, parts that are empty, strings with total length outside 4 to 12, and non-digit characters. Test each boundary on both sides rather than only a few happy paths.`,
    tags: ['Edge Cases', 'Boundaries'],
  },
  {
    id: 'sd-chatscale-1',
    category: 'System Design',
    question: 'How do you scale WebSocket chat across several servers?',
    answer: `Each server keeps only its own sockets. When a message arrives it is delivered to local members of the room and published to a per-room channel (chat:room:name) on a shared bus; every server subscribed to that room delivers to its local members and skips messages tagged with its own origin id, so nothing is delivered twice.

My version also has a per-connection token bucket, a connection cap, a send timeout that drops slow consumers, a bus timeout so a dead bus cannot stall senders, and bus-message validation. 19 tests with live uvicorn servers, 19 mutants (1 equivalent survivor). The bus was my MiniRedis, **not** real Redis, and I ran no Nginx or Compose.`,
    tags: ['WebSocket', 'Redis Pub/Sub', 'Scaling'],
  },
  {
    id: 'sd-chatscale-2',
    category: 'System Design',
    question: 'What guarantees does Pub/Sub give a chat system, and what does it not?',
    answer: `At-most-once delivery, ordering only per publisher, no history and no replay. A client that reconnects, or a server that briefly loses the bus, misses messages in the gap. For durable history or guaranteed delivery you need a log (Redis Streams, Kafka) plus per-client offsets, and clients must be able to ask "what did I miss".`,
    tags: ['Delivery Guarantees', 'Pub/Sub', 'Streams'],
  },
  {
    id: 'vue-pixelgrid-1',
    category: 'Vue',
    question: 'How do you virtualise a grid in both directions in Vue?',
    answer: `Keep a full-size spacer so the scrollbars are right, compute the visible row range and column range from scrollTop, scrollLeft and the cell size (plus overscan), and render only that rectangle with each cell positioned by transform. Throttle scroll handling to one state update per animation frame. Sticky headers sit outside the scrolled box and are shifted by the scroll offset.

28 jsdom tests. **Not verified:** real-browser scroll smoothness; I did not measure frame rate and ran no mutation check for this project.`,
    tags: ['Virtualization', 'requestAnimationFrame', 'Vue'],
  },
  {
    id: 'vue-pixelgrid-2',
    category: 'Vue',
    question: 'Why use transform instead of top/left to position virtualised cells?',
    answer: `Transforms are applied by the compositor and do not trigger layout, so moving many cells during scroll is cheaper than changing top and left, which force layout. It also keeps positioning independent of the container's layout.`,
    tags: ['Performance', 'CSS'],
  },
  {
    id: 'dsa-changemaker-1',
    category: 'DSA',
    question: 'What is the difference between coin change for minimum coins, combinations and permutations?',
    answer: `Minimum coins: dp[a] = 1 + min(dp[a - c]). Number of **combinations** (order does not matter): loop coins on the outside and amounts on the inside, so each multiset is counted once. Number of **permutations** (order matters): loop amounts on the outside and coins on the inside. Swapping the two loops turns one problem into the other.

103 tests and 16 mutants (15 caught, 1 equivalent). A plain recursion took 64 s at amount 35 with coins {1,2,5} while memoised and tabulated versions were instant.`,
    tags: ['Dynamic Programming', 'Coin Change'],
  },
  {
    id: 'dsa-changemaker-2',
    category: 'DSA',
    question: 'Why does greedy coin change fail for some coin systems?',
    answer: `Greedy (always take the largest coin) is only optimal for canonical systems. With coins {1, 3, 4} and amount 6, greedy takes 4 + 1 + 1 (three coins) but 3 + 3 (two coins) is better. DP considers every coin at every amount, so it is correct for any system.`,
    tags: ['Greedy', 'Counterexample'],
  },
  {
    id: 'sd-dripshape-1',
    category: 'System Design',
    question: 'What is the difference between a leaky-bucket shaper and a token-bucket limiter?',
    answer: `A token bucket allows bursts (up to the bucket size) and **rejects** the excess. A leaky-bucket shaper **queues** requests and releases them at a constant rate, so the output is smooth; it only rejects when the queue is full.

My shaper uses virtual scheduling: each admitted request gets the next free time slot, so there is no background task and admission is O(1). In a test, a burst of 8 requests at 20 per second with a queue of 5 gave five 200 responses spread over at least 150 ms and three 429s with Retry-After. 13 tests and 11 mutants, all caught.

**Not verified:** multiple workers (each would shape on its own) and clients whose timeout is shorter than the queue delay.`,
    tags: ['Leaky Bucket', 'Traffic Shaping', 'Rate Limiting'],
  },
  {
    id: 'sd-dripshape-2',
    category: 'System Design',
    question: 'Does an idle period let a leaky bucket send a bigger burst afterwards?',
    answer: `No. That is the point of shaping: the next free slot is max(now, next_slot), so idle time banks no credit and a burst after silence is still spaced out. A token bucket is the opposite: idle time refills tokens and allows a burst. I tested this with a long idle gap followed by three requests, which came out 0, 0.1 and 0.2 seconds apart at 10 per second.`,
    tags: ['Burst', 'Idle Credit'],
  },
  {
    id: 'react-sortablekit-1',
    category: 'React & Angular',
    question: 'How do you make a drag-and-drop list accessible without a library?',
    answer: `Offer a keyboard path that does everything the pointer does: Space lifts the focused item, ArrowUp and ArrowDown move it, Space drops it, Escape cancels, and a polite live region announces "Picked up B, position 2 of 4" and the new position at each step. Show a live preview but call onChange only on drop, so Escape really cancels.

I modelled the drag as a small reducer (idle or dragging with from and over) and pure helpers for move and drop index, then tested pointer and keyboard flows. 37 tests; 22 mutants with 21 caught (the survivor is equivalent). jsdom has no layout, so pointer tests fake the row rectangles; I did **not** test on a real browser or touch device.`,
    tags: ['Drag and Drop', 'Accessibility', 'React'],
  },
  {
    id: 'react-sortablekit-2',
    category: 'React & Angular',
    question: 'How do you decide where a dragged item lands?',
    answer: `Compare the pointer Y with the vertical midpoints of the **other** rows (excluding the dragged one) and count how many midpoints the pointer is below; that count is the target index. Including the dragged row's own midpoint makes the item jump when you hover over its old position, which one of my tests now catches.`,
    tags: ['Algorithms', 'UI'],
  },
  {
    id: 'dsa-guesscount-1',
    category: 'DSA',
    question: 'How does HyperLogLog count distinct items in a few kilobytes?',
    answer: `Hash each item to 64 bits. The first p bits choose one of m = 2^p registers; in the remaining bits, record the position of the first 1-bit. A register that has seen a rank of r suggests about 2^r items landed in it, and the harmonic mean over registers (with a bias constant) gives the estimate. Small counts use linear counting instead. Standard error is about 1.04 divided by the square root of m.

Measured with p = 12 (4 096 registers): 1 000 000 distinct ids estimated within 1.08%, against about 85 MB for an exact Python set. 27 tests, 19 mutants with 18 caught (the survivor is equivalent in practice). I used the basic algorithm, not HyperLogLog++ with bias tables.`,
    tags: ['HyperLogLog', 'Probabilistic Data Structures', 'Cardinality'],
  },
  {
    id: 'dsa-guesscount-2',
    category: 'DSA',
    question: 'Why can HyperLogLog sketches be merged, and why does that matter?',
    answer: `Because each register stores a maximum, the union of two streams is the per-register max of their sketches. So you can count per shard or per day and combine the results without re-reading the data, and merging is commutative, idempotent and loses no accuracy compared with sketching the union directly. My tests assert that merging equals the sketch of the union exactly.`,
    tags: ['Mergeable Sketches', 'Distributed Counting'],
  },
  {
    id: 'sd-pagerunner-1',
    category: 'System Design',
    question: 'Why is keyset (cursor) pagination faster and more correct than OFFSET?',
    answer: `OFFSET makes the database walk and discard all the skipped rows, so deep pages get slower, and rows inserted while paging shift everything so items repeat or vanish. Keyset pagination remembers the last row's sort key and asks for rows after it with WHERE (created_at, id) < (?, ?), which an index answers directly.

On 500 000 SQLite rows, the page at offset 499 000 took 22 ms with OFFSET and 0.18 ms with the keyset query, and the page at offset 0 was the same for both. The sort key must be unique, so I use (created_at, id) with id as the tie-breaker. 23 tests, 17 mutants (1 equivalent survivor). SQLite only; I did not test Postgres plans.`,
    tags: ['Pagination', 'Keyset', 'SQL Indexes'],
  },
  {
    id: 'sd-pagerunner-2',
    category: 'System Design',
    question: 'How do you keep an opaque pagination cursor safe?',
    answer: `Treat it as untrusted input: decode, check that it is exactly two integers (rejecting bools and strings), return 400 on anything else, and only ever pass the values as bound parameters, never into the SQL text. Clamp the page size. A cursor is not signed in my version, so a client can forge a position; that is fine for a public list but not for per-user data, where you would sign it.`,
    tags: ['Security', 'Input Validation', 'Cursor'],
  },
  {
    id: 'dsa-gridsum-1',
    category: 'DSA',
    question: 'How does a 2D Fenwick tree support point updates and rectangle sums?',
    answer: `A 1D Fenwick tree stores partial sums over ranges whose size is the lowest set bit of the index; a 2D one nests that in both dimensions. Update adds a delta at (r, c) and walks both indices upward with i += i & -i; the prefix query walks downward with i -= i & -i. A rectangle sum is inclusion-exclusion over four prefix sums. Both operations are O(log R · log C).

Measured on 500×500 with 2 000 mixed operations: 33 ms against about 3 s for a naive scan (roughly 91×), with identical answers. 25 tests against a naive oracle; I ran no mutation check on this one.`,
    tags: ['Fenwick Tree', 'Binary Indexed Tree', '2D Queries'],
  },
  {
    id: 'dsa-gridsum-2',
    category: 'DSA',
    question: 'When would you choose a 2D prefix-sum table over a Fenwick tree?',
    answer: `If the grid never changes: a prefix table answers any rectangle in O(1) after an O(R·C) build. If cells change, every update would force rebuilding a quarter of the table on average, so a Fenwick tree (logarithmic update and query) wins. I did not benchmark the prefix table; this is the complexity argument only.`,
    tags: ['Prefix Sums', 'Trade-offs'],
  },
  {
    id: 'dsa-arbitrage-1',
    category: 'DSA',
    question: 'How do you detect currency arbitrage with Bellman-Ford?',
    answer: `A cycle of exchange rates is profitable when the product of rates is greater than 1. Take weights of -log(rate): the product becomes a sum, and "greater than 1" becomes "negative total", so arbitrage is a **negative cycle**. Start every node at distance 0 (a virtual source) so cycles in any component are found; if a relaxation still happens in the n-th pass, a negative cycle exists, and walking predecessors n steps lands inside it so you can extract it and check its profit.

Tests compared against an exhaustive cycle search on 60 random graphs, and the tests found a real bug (an empty rate table crashed). An epsilon of 1e-12 stops float noise on break-even loops counting as profit. This finds paper arbitrage only; fees and spreads are ignored.`,
    tags: ['Bellman-Ford', 'Negative Cycle', 'Graphs'],
  },
  {
    id: 'dsa-arbitrage-2',
    category: 'DSA',
    question: 'Why take logarithms of the exchange rates?',
    answer: `Shortest-path algorithms add edge weights but exchange rates multiply. Since log(a·b) = log a + log b, using -log(rate) turns a product into a sum and flips the direction, so a profitable loop (product above 1) has a negative sum. Rates must be positive and finite, otherwise the logarithm is undefined, which my code rejects with a clear error.`,
    tags: ['Logarithms', 'Graph Weights'],
  },
  {
    id: 'dsa-hullfinder-1',
    category: 'DSA',
    question: 'How does Graham scan (monotone chain) build a convex hull?',
    answer: `Sort the points, then sweep once left to right building the lower hull and once right to left building the upper hull. For each new point, while the last two hull points and the new point do not make a strict left turn (cross product <= 0), pop the last point. Concatenate both halves. Sorting dominates, so it is O(n log n).

Using <= 0 drops collinear points on edges. 95 tests, including 80 random point sets on a small grid (lots of duplicates and collinear points) against an O(n³) brute force, and a 52 000-point run. 12 mutants; the 3 survivors are equivalent. **Not verified:** near-collinear floating-point input, where the cross product can round the wrong way.`,
    tags: ['Convex Hull', 'Graham Scan', 'Cross Product'],
  },
  {
    id: 'dsa-hullfinder-2',
    category: 'DSA',
    question: 'What does the sign of the cross product tell you?',
    answer: `For points o, a, b, cross(o, a, b) = (a-o) × (b-o). Positive means b is to the left of the directed line o→a (a counter-clockwise turn), negative means right (clockwise), zero means collinear. The hull algorithm only needs this sign, which also avoids angles, square roots and division.`,
    tags: ['Geometry', 'Orientation Test'],
  },
  {
    id: 'dsa-flightpath-1',
    category: 'DSA',
    question: 'Why does plain greedy DFS fail on Reconstruct Itinerary, and how does Hierholzer fix it?',
    answer: `The problem is an Eulerian path: use every edge exactly once. Greedy "always take the smallest destination" can walk into a dead end while other tickets are unused (JFK→KUL, JFK→NRT, NRT→JFK: greedy goes to KUL and strands the rest). Hierholzer's algorithm consumes edges as it goes and appends a node to the result only **when it has no edges left, on the way back**. After reversing, dead ends land at the end of the route.

My version is iterative (a 20 000-leg chain works), uses a min-heap per airport for lexicographic order, and checks the degree conditions plus the final length. 131 tests including 120 random ticket sets against an exhaustive backtracking oracle.`,
    tags: ['Hierholzer', 'Eulerian Path', 'Graphs'],
  },
  {
    id: 'dsa-flightpath-2',
    category: 'DSA',
    question: 'How do you check that an Eulerian path exists before searching?',
    answer: `For a directed graph: either every node has in-degree equal to out-degree (a circuit exists), or exactly one node has out-degree one more than in-degree (the start) and exactly one has in-degree one more (the end). The edges must also all be reachable from the start, which degrees alone do not prove, so I verify the final route length equals tickets plus one.`,
    tags: ['Degree Conditions', 'Connectivity'],
  },
  {
    id: 'dsa-rooftop-1',
    category: 'DSA',
    question: 'How do you solve Trapping Rain Water II on a 2D grid?',
    answer: `Water at a cell is limited by the lowest wall on the best escape path to the border, so work **inward from the border**. Put all border cells in a min-heap by height. Repeatedly pop the lowest; for each unvisited neighbour, trapped water is max(0, popped height - neighbour height), and push the neighbour with height max(popped, neighbour). Processing lowest first guarantees a cell's level is final when it is assigned. O(R·C·log(R·C)).

I checked it against an independent fixpoint relaxation on 150 random grids plus the known examples (4 and 10). 164 tests; 9 mutants with 8 caught, the survivor equivalent.`,
    tags: ['Heap', 'Grid', 'Trapping Rain Water'],
  },
  {
    id: 'dsa-rooftop-2',
    category: 'DSA',
    question: 'Why does the 1D two-pointer trick not extend to 2D?',
    answer: `In 1D water can only leak left or right, so the smaller of the two side maxima decides the level. In 2D it can leak through any path to the border, and the limiting height is the lowest point on the best such path, which is not captured by looking in two directions. Expanding from the border with a heap computes exactly that bottleneck.`,
    tags: ['Two Pointers', 'Generalisation'],
  },
  {
    id: 'dsa-stackmax-1',
    category: 'DSA',
    question: 'What is the difference between 0/1 and unbounded knapsack in code?',
    answer: `In the recursion, taking an item **stays on the same index** for unbounded (reusable) and moves to the next index for 0/1. In the 1D table, unbounded iterates the budget **ascending** so dp[b - cost] may already include the same item, and 0/1 iterates **descending** so it cannot. My tests show the same items giving 15 versus 3 for a reusable versus single item, and a mutation that flipped the loop direction was caught.

Benchmark with 14 instance types: budget 50 took 157 ms brute force, 0.3 ms memoised and 0.1 ms tabulated. With only a few item types the brute force is not very slow, so the benchmark needed many types. 136 tests, 15 mutants (2 equivalent survivors).`,
    tags: ['Knapsack', 'Dynamic Programming', 'Loop Order'],
  },
  {
    id: 'dsa-stackmax-2',
    category: 'DSA',
    question: 'How do you recover which items were chosen, not just the maximum?',
    answer: `Store alongside dp[b] the item that was added last to reach it (or -1 for "no better than dp[b-1]"). Walk backwards from the budget: add one of the stored item, subtract its cost, and repeat. I assert that the reconstructed counts cost at most the budget and add up to exactly the reported best.`,
    tags: ['Reconstruction', 'Backtracking Pointers'],
  },
  {
    id: 'dsa-globmatch-1',
    category: 'DSA',
    question: 'Walk through the DP for wildcard matching.',
    answer: `dp[i][j] means the first i characters of the string match the first j characters of the pattern. dp[0][0] is true; dp[0][j] is true only if the pattern prefix is all stars (a star can match nothing). For a star, dp[i][j] = dp[i][j-1] (star matches nothing) or dp[i-1][j] (star swallows one more character and stays). Otherwise dp[i][j] = dp[i-1][j-1] and the characters match (or the pattern has ?).

I wrote four versions (recursive, memoised, table, rolling row for O(pattern) space) and compared all of them with fnmatch on 200 random inputs. At n = 22 on a never-matching input the plain recursion took 2.4 s against 0.17 ms for the table. 315 tests, 17 mutants all caught. No character classes or escaping.`,
    tags: ['Dynamic Programming', 'Wildcard Matching', 'Memoization'],
  },
  {
    id: 'dsa-globmatch-2',
    category: 'DSA',
    question: 'How is wildcard matching different from regex matching with *?',
    answer: `In wildcard (glob) matching a star matches **any sequence** on its own. In regular expressions a star means "zero or more of the preceding element", so it is tied to what comes before it, and the recurrence has to look at the previous pattern character. The table has the same shape but the transitions differ.`,
    tags: ['Regex', 'Glob'],
  },
  {
    id: 'dsa-alienscript-1',
    category: 'DSA',
    question: 'How do you derive letter order from a sorted list of alien words?',
    answer: `Compare only **adjacent** words (sortedness is transitive), and for each pair take the **first differing letter** x before y as an edge x→y. Nothing after the first difference carries information. Then run a topological sort (Kahn's algorithm). If the output has fewer letters than exist, there is a cycle and no valid alphabet.

Two traps: "abc" appearing before "ab" is impossible and is not a cycle in the graph, so it needs its own check; and letters that appear in no constraint must still be output. 193 tests, including 120 random hidden alphabets and 60 random lists checked against exhaustive permutation search. 13 mutants, all caught.`,
    tags: ['Topological Sort', 'Kahn', 'Graph Construction'],
  },
  {
    id: 'dsa-alienscript-2',
    category: 'DSA',
    question: 'What happens when several valid alphabets exist?',
    answer: `Any topological order is valid, so the algorithm returns one of them. I break ties alphabetically among letters that become ready at the same time so the answer is deterministic and testable; a test where one letter frees two others checks it. Enumerating all valid orders needs backtracking over the ready set.`,
    tags: ['Determinism', 'Topological Order'],
  },
  {
    id: 'dsa-conflictmap-1',
    category: 'DSA',
    question: 'How do you check whether a graph is bipartite?',
    answer: `Two-colour it: colour a start node 0, give every neighbour the opposite colour using BFS or DFS, and fail the moment a neighbour already has the **same** colour as the current node (that proves an odd cycle). Repeat from every unvisited node, otherwise a bad component after a good one is missed. A self-loop is never bipartite.

I implemented BFS, iterative DFS and a Union-Find version where union(u, opposite(v)) records "u and v differ" and a node ending up in the same set as its own opposite is a contradiction. All three agree with exhaustive 2-colouring on 150 random graphs; a 50 000-node path works without recursion. 161 tests, 15 mutants (3 equivalent survivors).`,
    tags: ['Bipartite', 'Graph Coloring', 'Union-Find'],
  },
  {
    id: 'dsa-conflictmap-2',
    category: 'DSA',
    question: 'What is the relationship between bipartite graphs and odd cycles?',
    answer: `A graph is bipartite if and only if it contains no odd-length cycle. Colouring fails exactly when it forces two adjacent nodes onto the same colour, which happens around an odd cycle. A triangle fails, a square does not.`,
    tags: ['Odd Cycle', 'Graph Theory'],
  },
  {
    id: 'dsa-rotatefind-1',
    category: 'DSA',
    question: 'How do you binary-search a rotated sorted array?',
    answer: `At each step at least one half is sorted. If a[lo] <= a[mid], the left half is sorted: if the target lies in [a[lo], a[mid]) go left, otherwise right. Otherwise the right half is sorted, and the same check applies on (a[mid], a[hi]]. That keeps O(log n) for unique values (a read counter showed fewer than 100 reads for 100 000 elements).

With duplicates, a[lo] == a[mid] == a[hi] hides which half is sorted, so you can only shrink both ends by one, and the worst case degrades to O(n); my test made that visible with more than 5 000 reads on an array that is all 1s with a single 0. 379 tests; 17 mutants with 14 caught, the rest equivalent.`,
    tags: ['Binary Search', 'Rotated Array', 'Duplicates'],
  },
  {
    id: 'dsa-rotatefind-2',
    category: 'DSA',
    question: 'Where does a rotated sorted array show up in real systems?',
    answer: `In a fixed-size circular buffer (a wrapped log file or ring buffer) once it has overwritten its oldest entries: the storage order is the write order, which is a rotated sorted array by timestamp. I built a small ring-buffer finder that binary-searches it in place without copying, and a test that checks the non-decreasing guard uses the newest entry, not the last slot.`,
    tags: ['Ring Buffer', 'Logs'],
  },
  {
    id: 'dsa-criticalpath-1',
    category: 'DSA',
    question: 'How does the Critical Path Method find which tasks cannot slip?',
    answer: `Topologically sort the tasks. **Forward pass**: earliest start = latest earliest-finish among dependencies; earliest finish = start + duration; the project length is the largest earliest finish. **Backward pass** in reverse order: latest finish = smallest latest-start among dependents (or the project length), latest start = finish - duration. Slack = latest start - earliest start, and zero-slack tasks form the critical path. It is longest path in a DAG, O(V+E).

In a diamond A→(B 5, C 1)→D, B is critical and C has 4 units of slack. 164 tests including 150 random DAGs checked against an exhaustive longest-path oracle; 20 mutants, 19 caught. A cycle is reported with the names of the tasks stuck.`,
    tags: ['CPM', 'Longest Path', 'Topological Sort'],
  },
  {
    id: 'dsa-criticalpath-2',
    category: 'DSA',
    question: 'Why does Dijkstra not solve longest path in a DAG, and what does?',
    answer: `Dijkstra greedily finalises the nearest node and relies on non-negative weights; maximising breaks that argument (negating weights creates negative edges). In a DAG there is no cycle to worry about, so dynamic programming in topological order is correct and linear: each node's best value is computed after all its predecessors.`,
    tags: ['DAG', 'Dynamic Programming'],
  },
  {
    id: 'dsa-treejump-1',
    category: 'DSA',
    question: 'How does binary lifting answer k-th ancestor and LCA queries?',
    answer: `Precompute up[j][v], the 2^j-th ancestor of v, using up[j][v] = up[j-1][up[j-1][v]] (O(N log N)). The k-th ancestor is found by jumping once for each set bit of k. For the LCA, first lift the deeper node to the other's depth, then for j from high to low jump both nodes whenever their 2^j-th ancestors differ; the answer is the parent of where they end.

73 tests including an exhaustive all-pairs check and 60 random trees against naive walks; on a 100 000-node chain, 2 000 LCA queries were faster per query than the naive walk. 18 mutants, 17 caught. The constructor rejects zero or several roots and cycles.`,
    tags: ['Binary Lifting', 'LCA', 'Trees'],
  },
  {
    id: 'dsa-treejump-2',
    category: 'DSA',
    question: 'When would you use Euler tour plus RMQ instead of binary lifting for LCA?',
    answer: `When you need O(1) per query after O(N log N) preprocessing and can afford the extra structure. Binary lifting is O(log N) per query but is simpler and gives k-th ancestor and distance almost for free. I only implemented binary lifting, so this is the standard trade-off, not something I measured.`,
    tags: ['Euler Tour', 'RMQ', 'Trade-offs'],
  },
  {
    id: 'dsa-orgdepth-1',
    category: 'DSA',
    question: 'How do tree diameter and maximum path sum share one DFS pattern?',
    answer: `Both are post-order: each node **returns one thing to its parent** (its height, or its best downward gain) and **updates a separate global answer** using its two best children (height1 + height2 + 1 for diameter; score + best1 + best2 for path sum, where a branch with non-positive gain is dropped). The path need not pass through the root.

A mistake I made and fixed: storing a path list at every node made the first version O(n²) on a 50 000-node chain and the test timed out. Keeping only a height and a best-child pointer and rebuilding the path once at the end is O(n). 161 tests including 150 random trees against O(n²) brute-force oracles; 15 mutants, 14 caught.`,
    tags: ['Tree DP', 'Post-order DFS', 'Max Path Sum'],
  },
  {
    id: 'dsa-orgdepth-2',
    category: 'DSA',
    question: 'Why use max(0, child gain) in Binary Tree Maximum Path Sum?',
    answer: `A branch whose best downward path is negative can only reduce the total, so you simply do not extend into it. The node itself can still be negative and bridge two branches, but a path is a single non-empty chain, so if every value is negative the answer is the largest single node, which my tests check.`,
    tags: ['Greedy Choice', 'Negative Values'],
  },
  {
    id: 'dsa-mo-1',
    category: 'DSA',
    question: 'How does Mo\'s algorithm answer many range queries quickly?',
    answer: `All queries are known in advance (offline). Sort them by (l divided by the block size, r), with r alternating ascending and descending between blocks, and move a single sliding window one step at a time, with O(1) add and remove that keep the answer up to date. Left moves are bounded per block and right moves sweep each block once.

For "most frequent value" the maximum frequency must be able to **drop** when an element is removed, so I keep counts of counts. On 20 000 elements and 5 000 queries, pointer moves were under a tenth of the naive scan steps, and the odd/even trick reduced them further. 136 tests with 120 random cases against brute force; 19 mutants, 17 caught. Note the final mode lookup scans the distinct values per query.`,
    tags: ["Mo's Algorithm", 'Sqrt Decomposition', 'Offline Queries'],
  },
  {
    id: 'dsa-mo-2',
    category: 'DSA',
    question: 'When would you not use Mo\'s algorithm?',
    answer: `When queries arrive one at a time and must be answered immediately, when the array changes between queries (a harder variant with updates exists), or when a segment tree or Fenwick tree already answers the query in O(log n). Mo's helps with aggregates that are easy to add and remove one element at a time but hard to merge across tree nodes, such as the mode.`,
    tags: ['Offline vs Online', 'Segment Tree'],
  },
  {
    id: 'dsa-textscan-1',
    category: 'DSA',
    question: 'How does Boyer-Moore skip text instead of checking every position?',
    answer: `Compare the pattern against the text **right to left**. On a mismatch, look up the offending text character's last occurrence in the pattern (precomputed table) and shift so they line up; if that character is not in the pattern, shift by the whole pattern length; always shift at least 1. That is the bad-character rule.

Measured on 1.5 million characters: 0.12 to 0.21 character comparisons per text character, and 70 to 114 ms against about 180 ms for a naive scan. With only the bad-character rule the worst case is still O(n·m) (my test shows it on a near-repetitive input); the good-suffix rule is not implemented. 215 tests including 200 random inputs against naive search; 16 mutants, 15 caught.`,
    tags: ['Boyer-Moore', 'String Search', 'Bad Character Rule'],
  },
  {
    id: 'dsa-textscan-2',
    category: 'DSA',
    question: 'What bug do people hit in the Boyer-Moore shift calculation?',
    answer: `If the mismatching text character occurs in the pattern to the **right** of the mismatch position, j - last[c] is zero or negative, which would make you shift backwards or loop forever. Take max(1, j - last[c]). A test of mine uses the pattern "aba" over text containing b where this happens, and a mutation that removed the max was caught.`,
    tags: ['Edge Cases', 'Off-by-one'],
  },
  {
    id: 'sd-hedge-1',
    category: 'System Design',
    question: 'How do you choose the delay for a hedged request, and what goes wrong if you pick it badly?',
    answer: `Set it above the typical latency but well below the tail. In my simulation (5% of calls take 250 ms instead of 10 ms) hedging at the baseline p75 cut p99 from 261 ms to 48 ms while only 8% of requests were hedged. Hedging at the p95 never fired at all, because p95 sat on the slow latency itself, so p99 did not move. Too short a delay floods the backend with duplicate work; too long and you gain nothing.`,
    tags: ['Tail Latency', 'Hedging'],
  },
  {
    id: 'sd-hedge-2',
    category: 'System Design',
    question: 'When is request hedging unsafe or useless?',
    answer: `Unsafe for non-idempotent requests, since two copies may both run. Useless when slowness is correlated, for example both replicas share a saturated dependency, because the second copy is equally slow. It also adds load, so you want a cap on the hedge rate. My implementation counts extra calls and cancels and awaits every loser so abandoned attempts do not leak, but it has no budget cap, which I list as not verified.`,
    tags: ['Idempotency', 'Load'],
  },
  {
    id: 'sd-jitter-1',
    category: 'System Design',
    question: 'Why does retry jitter matter after an outage?',
    answer: `Without it, clients that failed together retry together. In my simulation a fixed-delay policy produced 2750 requests in 9.0 s and exponential backoff without jitter 2750 requests over 102 s, both still arriving in synchronized waves. Full jitter finished with 1660 requests in 2.1 s and decorrelated jitter with 1215 requests in 2.3 s. Randomizing spreads the retry load so the recovering server is not hit by the same spike repeatedly.`,
    tags: ['Retries', 'Thundering Herd'],
  },
  {
    id: 'sd-jitter-2',
    category: 'System Design',
    question: 'How did you measure the retry spike fairly in your jitter lab?',
    answer: `My first metric, the peak requests per time bucket, was misleading because every policy has the same initial burst at t=0. I added a retry_peak metric that excludes the first attempt, which is what shows the difference between policies. The lesson is to check that a metric can distinguish the things you compare before trusting it.`,
    tags: ['Measurement', 'Simulation'],
  },
  {
    id: 'sd-slo-1',
    category: 'System Design',
    question: 'Why do burn-rate alerts use two windows instead of one?',
    answer: `The long window proves the burn is sustained, the short window proves it is still happening. Requiring both means a brief blip does not page and the alert resets quickly once the problem stops. In my tests a 3-minute total outage pages (burn about 50x against a 14.4x threshold) while a 30 second blip at about 8x does not. Burn rate is error rate divided by the error budget (1 - SLO).`,
    tags: ['SLO', 'Alerting'],
  },
  {
    id: 'sd-slo-2',
    category: 'System Design',
    question: 'What is the difference between a page and a ticket in burn-rate alerting?',
    answer: `It follows how fast the budget is being consumed. Fast burn (1 h and 5 min windows above 14.4x) and slow burn (6 h and 30 min above 6x) need a human now, so they page. A slow leak (72 h and 6 h above 1x) will eventually exhaust the budget but not tonight, so it opens a ticket. I used the commonly published thresholds for a 30-day SLO and did not tune them on real traffic.`,
    tags: ['Error Budget', 'On-call'],
  },
  {
    id: 'sd-windowguard-1',
    category: 'System Design',
    question: 'What is wrong with a fixed-window rate limiter and how does the sliding window counter fix it?',
    answer: `A fixed window resets at the boundary, so a client can send the full limit just before and just after it. In my test the fixed limiter admitted 100 then 100 across the boundary, while the sliding counter admitted fewer than 10 in the second burst. The counter estimates the rolling count as previous * (1 - elapsed fraction) + current, using only two keys per client. It is an approximation that assumes the previous window was evenly spread.`,
    tags: ['Rate Limiting', 'Redis'],
  },
  {
    id: 'sd-windowguard-2',
    category: 'System Design',
    question: 'How do you make a Redis rate limiter safe under concurrency without Lua?',
    answer: `INCR first, then compare, and DECR if the request is rejected, so the read-modify-write is a single atomic step per request instead of get-then-set. The trade-off is that a rejected request is briefly counted, so a concurrent request can be falsely rejected but the limit is never exceeded. I checked this with 8 threads against my MiniRedis server, not real Redis, so that is not verified against production Redis.`,
    tags: ['Concurrency', 'Atomicity'],
  },
  {
    id: 'sd-dedupegate-1',
    category: 'System Design',
    question: 'How does request coalescing (singleflight) differ from a cache, and why use both?',
    answer: `A cache avoids repeating work over time; coalescing avoids duplicate work happening at the same moment. In my test 20 concurrent naive requests ran the slow backend 20 times, while 20 coalesced requests ran it once and all returned the same computed_at. Coalescing does nothing for a request that arrives just after the call finished, so I added an optional short TTL cache for that second wave. The two together stop a stampede when a hot entry expires.`,
    tags: ['Cache Stampede', 'Concurrency'],
  },
  {
    id: 'sd-dedupegate-2',
    category: 'System Design',
    question: 'What can go wrong when many callers share one in-flight call?',
    answer: `Three things I tested. If the call fails, every waiter must get the error and the key must be released in a finally block, otherwise later callers hang or are stuck with a dead entry; errors must not be cached. If the first caller is cancelled, the shared work must not die with it, so I run it in its own task behind asyncio.shield. If the work hangs, waiters need their own timeouts, but the work still holds the key until it ends, which I list as not solved. It also works only inside one process; across instances you would need a shared lock plus notification, which I described but did not build.`,
    tags: ['Failure Modes', 'asyncio'],
  },
  {
    id: 'dsa-rankfinder-1',
    category: 'DSA',
    question: 'Why does a treap stay balanced without any explicit height check, and what does select(k) do with subtree sizes?',
    answer: `Random priorities make the shape the same as a BST built by inserting keys in random order, so the height is O(log n) in expectation whatever order the keys arrive in (20 000 sorted inserts stayed under 6*log2 n in my tests). select(k) compares k with the size of the left subtree: if k is smaller go left, if it falls within this node's count return it, otherwise subtract left size plus count and go right. rank(x) is the same walk in reverse, adding left size plus count each time you go right.`,
    tags: ['Balanced BST', 'Order Statistics'],
  },
  {
    id: 'dsa-rankfinder-2',
    category: 'DSA',
    question: 'When is an order-statistics tree actually better than a sorted list?',
    answer: `Only when you have many inserts and deletes mixed with rank or select queries, and a large enough size. My benchmark, pure Python with a matchmaking workload, showed the sorted list winning at 5 000 players (0.04 s against 0.15 s for the operations), roughly even at 100 000, and the treap about 34 times faster per operation at 1 000 000 (1.0 s against 33.8 s) because list inserts are O(n) memmoves. The crossover depends on the machine, so measure rather than assume. The treap's bound is expected, not worst-case, unlike AVL.`,
    tags: ['Trade-offs', 'Benchmarking'],
  },
  {
    id: 'react-smoothfilter-1',
    category: 'React & Angular',
    question: 'What do useTransition and useDeferredValue give you that debouncing does not?',
    answer: `Debouncing delays starting the work; the concurrent hooks start it immediately but at low priority, so React can interrupt and skip it when newer input arrives. In my jsdom test with a heavy 1 500-row list, typing 5 characters re-rendered the list inside every keystroke in naive mode, but only once in total with either hook, while the input was current after every keystroke. Use useTransition when you own the setState call, useDeferredValue when you only receive the value, for example as a prop.`,
    tags: ['Concurrent Rendering', 'Hooks'],
  },
  {
    id: 'react-smoothfilter-2',
    category: 'React & Angular',
    question: 'Does startTransition move expensive computation off the main thread?',
    answer: `No. The render is still synchronous JavaScript; React only makes it interruptible and lower priority, so a single very slow row still blocks. For genuinely heavy work you need virtualization or a Web Worker. Use isPending to show an updating indicator so users know the input was received. My measurements were in jsdom, not a real browser, so only the ordering and the number of list renders are meaningful, not the milliseconds.`,
    tags: ['Performance', 'Limits'],
  },
  {
    id: 'sd-slimbuild-1',
    category: 'System Design',
    question: 'How do multi-stage Docker builds shrink an image, and what ordering matters for caching?',
    answer: `A builder stage has the compilers and full toolchain and installs dependencies into a prefix; the final stage starts from a slim base and copies only that prefix and the app code, so none of the build tooling or pip cache ships. Put COPY requirements.txt and the install before COPY of the source so the dependency layer stays cached when only code changes. I could not run Docker where I worked, so I did not measure sizes; I wrote a linter that confirmed my naive Dockerfile breaks five rules (single stage, full runtime base, COPY . before install, pip cache, root) and the multi-stage one breaks none.`,
    tags: ['Docker', 'Image Size', 'Caching'],
  },
  {
    id: 'sd-slimbuild-2',
    category: 'System Design',
    question: 'What does .dockerignore do and why is it easy to forget?',
    answer: `The whole build context is sent to the builder and COPY . can pull any of it into an image, so .git, virtualenvs, caches and tests silently add size and leak files. In a synthetic tree my context calculation dropped from 15,150 bytes to 150 once .git and .venv were ignored. I also implemented only a subset of the ignore syntax (wildcards, double star, negation, directory patterns), so the real Docker rules are broader than what I tested.`,
    tags: ['Docker', 'Build Context'],
  },
  {
    id: 'ng-deferdash-1',
    category: 'React & Angular',
    question: 'How is @defer different from lazy-loaded routes, and how do you prove the split is real?',
    answer: `Routes split per page; @defer splits one block of a template, with its own trigger (idle by default, on viewport, on interaction, when a condition is true, timer, hover) and placeholder, loading and error states. The split is silent if the component is also imported eagerly: my first version kept all widgets in one file with an eager one, and the build produced no lazy chunks at all. After one component per file the build had four widget chunks, and a script that follows main.js static imports confirmed the widget code was outside the initial bundle.`,
    tags: ['@defer', 'Bundle Splitting'],
  },
  {
    id: 'ng-deferdash-2',
    category: 'React & Angular',
    question: 'Why does track matter in @for, and how did you test it?',
    answer: `track tells Angular how to match old and new items, so reordering moves existing DOM nodes instead of destroying and recreating them. With track w.id my test reversed the widget list and asserted the section elements were the identical objects in reverse order; tracking by index was caught by the same test. Also, @defer can add layout shift when a placeholder is swapped for content, which I did not measure.`,
    tags: ['Control Flow', 'Performance'],
  },
  {
    id: 'dsa-palincore-1',
    category: 'DSA',
    question: 'Explain the recurrence for the longest palindromic subsequence and why the table is filled by increasing length.',
    answer: `If the two ends match, keep both and add 2 to the answer for the inside; if not, one end is unused, so take the better of dropping the left or the right. dp[i][j] depends on dp[i+1][j-1], dp[i+1][j] and dp[i][j-1], all shorter substrings, so iterate by length. In my run plain recursion on 20 distinct letters made 1,048,575 calls while memoization used 190 distinct states and 381 calls; at 24 letters brute force took about 4.5 seconds against 0.1 ms for the table.`,
    tags: ['Dynamic Programming', 'Interval DP'],
  },
  {
    id: 'dsa-palincore-2',
    category: 'DSA',
    question: 'How do you get the minimum insertions to make a string a palindrome, and how do you build the result?',
    answer: `It is length minus the longest palindromic subsequence: the characters outside that subsequence each need a mirrored partner. To build it, walk the table: matching ends go on both sides, otherwise the dropped character is added to both sides. I checked the count against a brute-force search over all binary strings up to length 6 that no shorter palindrome contains the input, and that every constructed palindrome contains the input as a subsequence.`,
    tags: ['Dynamic Programming', 'Reconstruction'],
  },
];
