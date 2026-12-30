# InjectoPy — a mini dependency-injection container

`before_after.py` shows the pain (a class that builds its own `SmtpEmailClient` cannot be tested without sending mail) and the manual fix
(constructor injection). `injectopy.py` automates the wiring.

## Features
- `register(Interface, Impl, lifetime="singleton"|"transient")`, `register_instance(Interface, obj)`, factory functions as implementations.
- **Auto-wiring**: `resolve(cls)` reads `__init__` type hints (`typing.get_type_hints`, so string forward references work) and builds the graph recursively.
- Parameters it cannot resolve but that have a default (`int = 3`, `Optional[X] = None`) keep their default; otherwise `UnresolvableError` names the parameter **and the chain** (`Wrapper -> NeedsPrimitive`).
- **Cycle detection** with the full cycle in the message (`A -> B -> C -> A`); the in-progress stack is per thread and unwound in `finally`, so a failed resolve does not poison the next one.
- Singletons are created exactly once even when 32 threads resolve at once; re-registering invalidates the cached singleton.
- `@injectable` (bare or with `lifetime=`, `interface=`, `container=`) registers on import, like Angular's `@Injectable()`.

## The payoff test
`test_swapping_only_the_bottom_dependency...`: `Handler -> Controller -> Service -> EmailClient`; only `EmailClient` is replaced by a fake — none of the three classes in between is touched.

## Verification
- 14 pytest tests pass (`pip install -r requirements.txt && pytest`).
- Mutation checks, each caught: no cycle check, singleton not cached, no invalidation on re-register, no lock on singleton creation (needed a `sleep` in the test constructor — the first version of the test did **not** catch it, because the GIL hid the race), shared instead of per-thread resolving stack (likewise needed a better test), stack not unwound, ignoring defaults.
- Limits: constructor injection only (no property/method injection), no scoped lifetime (per-request), no async factories, no generic type parameters (`Repo[User]`), and `Protocol` classes are not auto-bound to implementations.
- Trade-off to keep in mind: the container hides the object graph; read `resolve` errors, not call sites, to see what gets built.
