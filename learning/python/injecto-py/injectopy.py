"""InjectoPy: a small constructor-injection container.

resolve(cls) reads __init__ type hints, resolves each parameter from the registry (recursively) and builds the object.
Supports interface->implementation registration, pre-built instances, singleton/transient lifetimes, default
parameter values, cycle detection with the full chain in the error, and an @injectable decorator.
"""
from __future__ import annotations

import inspect
import threading
import typing
from typing import Any, Callable, TypeVar

T = TypeVar("T")
SINGLETON, TRANSIENT = "singleton", "transient"


class DIError(Exception):
    pass


class CircularDependencyError(DIError):
    pass


class UnresolvableError(DIError):
    pass


class Container:
    def __init__(self) -> None:
        self._regs: dict[type, tuple[Callable[..., Any], str]] = {}
        self._instances: dict[type, Any] = {}
        self._local = threading.local()             # per-thread 'currently resolving' stack
        self._lock = threading.RLock()              # singleton creation must happen once even under threads

    # ── registration ─────────────────────────────────────────────────────────
    def register(self, interface: type, implementation: Callable[..., Any] | None = None, lifetime: str = TRANSIENT) -> "Container":
        if lifetime not in (SINGLETON, TRANSIENT):
            raise ValueError(f"unknown lifetime: {lifetime!r}")
        if not isinstance(interface, type):
            raise TypeError("interface must be a class")
        impl = implementation or interface
        if not callable(impl):
            raise TypeError("implementation must be callable (a class or factory)")
        with self._lock:
            self._regs[interface] = (impl, lifetime)
            self._instances.pop(interface, None)    # re-registering invalidates a cached singleton
        return self

    def register_instance(self, interface: type, instance: Any) -> "Container":
        with self._lock:
            self._instances[interface] = instance
            self._regs[interface] = (lambda: instance, SINGLETON)
        return self

    def is_registered(self, interface: type) -> bool:
        return interface in self._regs

    # ── resolution ───────────────────────────────────────────────────────────
    def resolve(self, interface: type[T]) -> T:
        stack: list[type] = self._stack()
        if interface in stack:
            chain = " -> ".join(c.__name__ for c in [*stack[stack.index(interface):], interface])
            raise CircularDependencyError(f"circular dependency: {chain}")
        impl, lifetime = self._regs.get(interface, (interface, TRANSIENT))
        if interface not in self._regs and not inspect.isclass(interface):
            raise UnresolvableError(f"{interface!r} is not registered")
        if lifetime == SINGLETON:
            with self._lock:
                if interface in self._instances:
                    return self._instances[interface]
                obj = self._build(interface, impl, stack)
                self._instances[interface] = obj
                return obj
        return self._build(interface, impl, stack)

    def _stack(self) -> list[type]:
        if not hasattr(self._local, "stack"):
            self._local.stack = []
        return self._local.stack

    def _build(self, interface: type, impl: Callable[..., Any], stack: list[type]) -> Any:
        stack.append(interface)
        try:
            kwargs = {}
            target = impl.__init__ if inspect.isclass(impl) else impl
            try:
                hints = typing.get_type_hints(target)
            except Exception as e:                    # unresolvable forward reference etc.
                raise UnresolvableError(f"cannot read type hints of {impl!r}: {e}") from e
            sig = inspect.signature(impl)
            for name, p in sig.parameters.items():
                if p.kind in (p.VAR_POSITIONAL, p.VAR_KEYWORD):
                    continue
                hint = hints.get(name)
                if hint is not None and self._can_resolve(hint):
                    kwargs[name] = self.resolve(hint)
                elif p.default is not inspect.Parameter.empty:
                    continue                          # fall back to the declared default
                else:
                    chain = " -> ".join(c.__name__ for c in stack)
                    raise UnresolvableError(f"cannot resolve parameter '{name}' of {getattr(impl, '__name__', impl)} "
                                            f"(hint: {hint!r}) while building {chain}")
            return impl(**kwargs)
        finally:
            stack.pop()

    def _can_resolve(self, hint: Any) -> bool:
        if hint in self._regs or hint in self._instances:
            return True
        return inspect.isclass(hint) and hint.__module__ != "builtins" and not typing.get_origin(hint)


# ── @injectable ──────────────────────────────────────────────────────────────
default_container = Container()


def injectable(cls: type[T] | None = None, *, lifetime: str = TRANSIENT, interface: type | None = None, container: Container | None = None):
    """Register a class when its module is imported (like Angular's @Injectable). Usable bare or with arguments."""
    def wrap(c: type[T]) -> type[T]:
        (container or default_container).register(interface or c, c, lifetime)
        return c
    return wrap(cls) if cls is not None else wrap
