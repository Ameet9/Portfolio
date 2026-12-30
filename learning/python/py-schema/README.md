# PySchema: a miniature Pydantic built on descriptors

A small validation library showing what Pydantic-style models do under the hood: declare typed fields on a class and get validation, coercion, defaults, nested models built from dicts, and **one combined error** listing every problem with its path. Pure Python, stdlib only.

```bash
python demo.py            # valid build, batched errors, validation on assignment
python -m pytest -q       # 33 tests
```

```python
class Address(BaseModel):
    street = Field(str, min_length=1)
    city = Field(str)

class User(BaseModel):
    name = Field(str, min_length=1)
    age = Field(int, ge=0, le=150)
    address = Field(Address)

User(name="", age="old", address={"street": "x"})
# 3 validation error(s)
#   name: length must be >= 1
#   age: not a valid integer
#   address.city: field required
```

## How it works (`pyschema.py`)
- **`Field` is a descriptor.** `__set__` runs on every assignment, so validation can't be skipped; `__set_name__` tells each field its attribute name at class-creation time, so the value is stored under a private `_name` (no clashes, and several instances stay independent). `__get__` on the class returns the `Field` itself, so declarations stay inspectable.
- **`BaseModel.__init_subclass__`** collects the fields (including inherited ones) into a registry, which is what lets `__init__`, `model_dump` and error reporting iterate over them.
- **Construction goes through `setattr`**, never straight into `__dict__`, so there is no bypass path around the descriptor.
- **All errors, not the first:** each field is validated separately, errors are collected with their location (`address.city`, `tags.2`), and one `ValidationError` is raised at the end. `as_dicts()` gives a machine-readable form.
- **Nesting:** a field whose type is a model accepts a dict and builds that model recursively; `list[Model]` works too, with indexed paths.
- **Coercion is lax by default and strict on request.** `"25"` becomes 25; `2.5`, `True`, and `""` do not become integers; numbers are never turned into strings; non-finite floats are rejected; `strict=True` turns coercion off.
- **Safe defaults:** mutable defaults are deep-copied and `default_factory` is supported, so instances never share a list.

## Verified
- **33 tests** covering descriptor behaviour (private storage, per-instance values, class access, validation on assignment with the old value kept on failure), batched and located errors, coercion matrices, strict mode, nullability, custom validators, nested dicts and lists of models, inheritance, defaults, and a nesting limit.
- **Mutation checks, each caught:** stopping at the first error, accepting `bool` as `int`, sharing a mutable default, letting `str` accept numbers, and removing the nesting limit. **The nesting-limit mutant first survived**: my hostile-input test nested 5,000 levels, so Python's `RecursionError` fallback produced the same message and hid it. I added a 40-level test that only the depth limit can fail.

## Limits and trade-offs
- Each field is validated once to collect errors and again when assigned through the descriptor, so validators run twice per construction. They should be pure and idempotent. Single-pass validation would need either a private fast path (a bypass) or threading a location through `__set__`.
- Supported types: `int`, `float`, `str`, `bool`, other model classes, `list[T]`/`set[T]`/`frozenset[T]`, `dict`, `Any`. No `Optional[...]` unions (use `nullable=True`), tuples, enums, dates, or JSON schema generation.
- It is not fast: every check is interpreted Python, whereas Pydantic v2's core is written in Rust. This version is for understanding, not for production.
- `extra="forbid"` (default) reports unknown keys; there is no aliasing or frozen mode.

## Interview answers
- **Descriptor vs `@property`:** a descriptor is reusable across attributes and classes; a property is the one-attribute version of the same protocol.
- **What `__set_name__` gives you:** the attribute name at class-creation time, so a descriptor can store values under the right private key without being told twice.
- **Why collect all errors?** One round trip surfaces every problem instead of fix-resubmit loops.
- **Metaclass vs descriptors:** a metaclass (or `__init_subclass__`) sees the *class* once and can build a registry or signature; descriptors see each *instance* attribute access. Real libraries use both.
