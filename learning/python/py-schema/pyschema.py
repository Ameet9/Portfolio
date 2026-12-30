"""PySchema: a miniature Pydantic built on descriptors.

* Field is a descriptor: assigning to an attribute runs validation (`__set__`), and
  `__set_name__` tells each Field which attribute it is, so values are stored under `_name`.
* BaseModel collects its Fields at class-creation time (`__init_subclass__`), builds instances
  only through `setattr` (so validation can never be bypassed), gathers EVERY error before
  raising one ValidationError, and recursively builds nested models from dicts.
* Coercion is lax by default (`"25"` -> 25) and can be switched off per field with `strict=True`.
"""
from __future__ import annotations

import copy
import types
import typing
from dataclasses import dataclass
from typing import Any, Callable

_MISSING = object()
MAX_DEPTH = 32


@dataclass(frozen=True)
class ErrorItem:
    loc: tuple          # path to the problem, e.g. ("address", "city") or ("tags", 2)
    msg: str

    def __str__(self) -> str:
        return f"{'.'.join(map(str, self.loc))}: {self.msg}"


class ValidationError(ValueError):
    def __init__(self, errors: list[ErrorItem]) -> None:
        self.errors = errors
        super().__init__(f"{len(errors)} validation error(s)\n" + "\n".join(f"  {e}" for e in errors))

    def as_dicts(self) -> list[dict]:
        return [{"loc": list(e.loc), "msg": e.msg} for e in self.errors]


class _Fail(Exception):
    """Internal: a value could not be coerced (message only; the caller adds the location)."""


def _coerce_scalar(tp: type, value: Any, strict: bool) -> Any:
    if tp is bool:
        if isinstance(value, bool):
            return value
        if strict:
            raise _Fail("expected a bool")
        if isinstance(value, str) and value.strip().lower() in ("true", "1", "yes", "false", "0", "no"):
            return value.strip().lower() in ("true", "1", "yes")
        if isinstance(value, int) and value in (0, 1):
            return bool(value)
        raise _Fail("not a valid boolean")
    if tp is int:
        if isinstance(value, bool):
            raise _Fail("expected an integer, got a bool")
        if isinstance(value, int):
            return value
        if strict:
            raise _Fail("expected an integer")
        if isinstance(value, float) and value.is_integer():
            return int(value)
        if isinstance(value, str):
            try:
                return int(value.strip())
            except ValueError:
                pass
        raise _Fail("not a valid integer")
    if tp is float:
        if isinstance(value, bool):
            raise _Fail("expected a number, got a bool")
        if isinstance(value, (int, float)):
            f = float(value)
        elif isinstance(value, str) and not strict:
            try:
                f = float(value.strip())
            except ValueError:
                raise _Fail("not a valid number")
        else:
            raise _Fail("expected a number")
        if f != f or f in (float("inf"), float("-inf")):
            raise _Fail("must be a finite number")
        return f
    if tp is str:
        if isinstance(value, str):
            return value
        raise _Fail("expected a string")          # numbers are never silently turned into text
    if isinstance(value, tp):
        return value
    raise _Fail(f"expected {tp.__name__}")


class Field:
    """Descriptor holding the declaration of one attribute and validating every assignment to it."""

    def __init__(self, type_: Any, *, default: Any = _MISSING, default_factory: Callable[[], Any] | None = None,
                 strict: bool = False, ge: float | None = None, le: float | None = None,
                 min_length: int | None = None, max_length: int | None = None,
                 validators: list[Callable[[Any], Any]] | None = None, nullable: bool = False) -> None:
        if default is not _MISSING and default_factory is not None:
            raise TypeError("give either default or default_factory, not both")
        self.type_, self.strict, self.nullable = type_, strict, nullable
        self.default, self.default_factory = default, default_factory
        self.ge, self.le, self.min_length, self.max_length = ge, le, min_length, max_length
        self.validators = validators or []
        self.name = "?"
        self.private = "_?"

    # -- descriptor protocol ------------------------------------------------
    def __set_name__(self, owner: type, name: str) -> None:
        self.name, self.private = name, "_" + name

    def __get__(self, instance: Any, owner: type | None = None) -> Any:
        if instance is None:
            return self                                   # class access returns the declaration
        try:
            return instance.__dict__[self.private]
        except KeyError:
            raise AttributeError(self.name)

    def __set__(self, instance: Any, value: Any) -> None:
        cleaned, errors = self.validate(value, (self.name,), 0)
        if errors:
            raise ValidationError(errors)
        instance.__dict__[self.private] = cleaned

    # -- validation ---------------------------------------------------------
    @property
    def required(self) -> bool:
        return self.default is _MISSING and self.default_factory is None

    def make_default(self) -> Any:
        return self.default_factory() if self.default_factory else copy.deepcopy(self.default)

    def validate(self, value: Any, loc: tuple, depth: int) -> tuple[Any, list[ErrorItem]]:
        if depth > MAX_DEPTH:
            return None, [ErrorItem(loc, "nesting too deep")]
        if value is None:
            return (None, []) if self.nullable else (None, [ErrorItem(loc, "must not be null")])
        try:
            out, errors = self._convert(self.type_, value, loc, depth)
        except RecursionError:
            return None, [ErrorItem(loc, "nesting too deep")]
        if errors:
            return None, errors
        return out, self._constraints(out, loc)

    def _convert(self, tp: Any, value: Any, loc: tuple, depth: int) -> tuple[Any, list[ErrorItem]]:
        origin = typing.get_origin(tp)
        if origin in (list, set, frozenset, tuple) and origin is not tuple:
            if isinstance(value, (str, bytes, dict)) or not isinstance(value, (list, tuple, set, frozenset)):
                return None, [ErrorItem(loc, f"expected a {origin.__name__}")]
            (inner,) = typing.get_args(tp) or (Any,)
            items, errors = [], []
            for i, v in enumerate(value):
                x, e = self._convert(inner, v, loc + (i,), depth + 1)
                errors += e
                items.append(x)
            return (None, errors) if errors else (origin(items), [])
        if tp is Any:
            return value, []
        if isinstance(tp, type) and issubclass(tp, BaseModel):
            if isinstance(value, tp):
                return value, []
            if not isinstance(value, dict):
                return None, [ErrorItem(loc, f"expected an object for {tp.__name__}")]
            try:
                return tp._build(value, loc, depth + 1), []
            except ValidationError as e:
                return None, e.errors
        try:
            return _coerce_scalar(tp, value, self.strict), []
        except _Fail as f:
            return None, [ErrorItem(loc, str(f))]

    def _constraints(self, v: Any, loc: tuple) -> list[ErrorItem]:
        errs: list[ErrorItem] = []
        if self.ge is not None and isinstance(v, (int, float)) and v < self.ge:
            errs.append(ErrorItem(loc, f"must be >= {self.ge}"))
        if self.le is not None and isinstance(v, (int, float)) and v > self.le:
            errs.append(ErrorItem(loc, f"must be <= {self.le}"))
        if hasattr(v, "__len__"):
            if self.min_length is not None and len(v) < self.min_length:
                errs.append(ErrorItem(loc, f"length must be >= {self.min_length}"))
            if self.max_length is not None and len(v) > self.max_length:
                errs.append(ErrorItem(loc, f"length must be <= {self.max_length}"))
        for fn in self.validators:
            try:
                if fn(v) is False:
                    errs.append(ErrorItem(loc, f"failed {getattr(fn, '__name__', 'validator')}"))
            except (ValueError, TypeError) as e:
                errs.append(ErrorItem(loc, str(e) or "invalid value"))
        return errs


class BaseModel:
    _fields: dict[str, Field] = {}
    extra = "forbid"                      # "forbid" (default) reports unknown keys, "ignore" drops them

    def __init_subclass__(cls, **kw: Any) -> None:
        super().__init_subclass__(**kw)
        fields: dict[str, Field] = {}
        for base in reversed(cls.__mro__):                    # inherit parents' fields, children may override
            for n, v in vars(base).items():
                if isinstance(v, Field):
                    fields[n] = v
        cls._fields = fields

    def __init__(self, **data: Any) -> None:
        errors = self._assign(data, (), 0)
        if errors:
            raise ValidationError(errors)

    @classmethod
    def _build(cls, data: dict, loc: tuple, depth: int) -> "BaseModel":
        obj = cls.__new__(cls)
        errors = obj._assign(data, loc, depth)
        if errors:
            raise ValidationError(errors)
        return obj

    def _assign(self, data: dict, loc: tuple, depth: int) -> list[ErrorItem]:
        errors: list[ErrorItem] = []
        if self.extra == "forbid":
            for k in data:
                if k not in self._fields:
                    errors.append(ErrorItem(loc + (str(k),), "unexpected field"))
        for name, field in self._fields.items():
            if name in data:
                value, errs = field.validate(data[name], loc + (name,), depth)
                if errs:
                    errors += errs
                    continue
                setattr(self, name, value)       # always through the descriptor, never into __dict__
            elif field.required:
                errors.append(ErrorItem(loc + (name,), "field required"))
            else:
                setattr(self, name, field.make_default())
        return errors

    def model_dump(self) -> dict:
        def dump(v: Any) -> Any:
            if isinstance(v, BaseModel):
                return v.model_dump()
            if isinstance(v, (list, tuple, set, frozenset)):
                return [dump(i) for i in v]
            return v
        return {n: dump(getattr(self, n)) for n in self._fields if hasattr(self, n)}

    def __eq__(self, other: object) -> bool:
        return type(self) is type(other) and self.model_dump() == other.model_dump()   # type: ignore[attr-defined]

    def __repr__(self) -> str:
        return f"{type(self).__name__}({', '.join(f'{k}={v!r}' for k, v in self.model_dump().items())})"
