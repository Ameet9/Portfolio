import pytest

from pyschema import BaseModel, ErrorItem, Field, ValidationError


class Address(BaseModel):
    street = Field(str, min_length=1)
    city = Field(str)


class User(BaseModel):
    name = Field(str, min_length=1, max_length=20)
    age = Field(int, ge=0, le=150)
    address = Field(Address)
    nickname = Field(str, default="anon")
    tags = Field(list[str], default_factory=list)


GOOD = {"name": "Ada", "age": 36, "address": {"street": "1 Main", "city": "London"}}


def err(exc):
    return sorted(str(e) for e in exc.value.errors)


# ---- descriptor mechanics ------------------------------------------------------
def test_valid_construction_and_nested_dict_becomes_model():
    u = User(**GOOD)
    assert isinstance(u.address, Address) and u.address.city == "London"
    assert u.nickname == "anon" and u.tags == []


def test_class_access_returns_the_field_and_values_are_stored_privately():
    assert isinstance(User.age, Field) and User.age.name == "age"       # __set_name__ filled it in
    u = User(**GOOD)
    assert u.__dict__["_age"] == 36 and "age" not in u.__dict__


def test_each_instance_has_its_own_values():
    a, b = User(**GOOD), User(**{**GOOD, "name": "Bob"})
    assert (a.name, b.name) == ("Ada", "Bob")


def test_validation_runs_on_assignment_too():
    u = User(**GOOD)
    u.age = "41"
    assert u.age == 41
    with pytest.raises(ValidationError):
        u.age = "old"
    assert u.age == 41                                   # a failed assignment leaves the old value
    with pytest.raises(ValidationError):
        u.address = {"street": "x"}                      # nested validation also on assignment


def test_defaults_are_copied_not_shared():
    a, b = User(**GOOD), User(**GOOD)
    a.tags.append("x")
    assert b.tags == []                                   # default_factory gives each instance its own list


def test_mutable_default_value_is_deep_copied():
    class M(BaseModel):
        items = Field(list, default=[])
    a, b = M(), M()
    a.items.append(1)
    assert b.items == []


# ---- errors are batched, located, and clear ----------------------------------------
def test_all_errors_reported_at_once_with_paths():
    with pytest.raises(ValidationError) as e:
        User(name="", age="old", address={"street": "x"}, tags=["ok", 5])
    assert err(e) == ["address.city: field required", "age: not a valid integer",
                      "name: length must be >= 1", "tags.1: expected a string"]


def test_missing_and_unexpected_fields():
    with pytest.raises(ValidationError) as e:
        User(name="Ada", colour="blue")
    assert err(e) == ["address: field required", "age: field required", "colour: unexpected field"]


def test_extra_ignore_mode_drops_unknown_keys():
    class Loose(BaseModel):
        extra = "ignore"
        a = Field(int)
    assert Loose(a=1, zzz=2).model_dump() == {"a": 1}


def test_error_structure_is_machine_readable():
    with pytest.raises(ValidationError) as e:
        User(**{**GOOD, "age": -1})
    assert e.value.as_dicts() == [{"loc": ["age"], "msg": "must be >= 0"}]
    assert isinstance(e.value.errors[0], ErrorItem)


# ---- coercion ----------------------------------------------------------------------
@pytest.mark.parametrize("raw,expected", [("25", 25), (25, 25), (25.0, 25), (" 7 ", 7)])
def test_int_coercion_accepts_clean_values(raw, expected):
    class M(BaseModel):
        n = Field(int)
    assert M(n=raw).n == expected


@pytest.mark.parametrize("raw", ["2.5", 2.5, "abc", True, [], {}, "", "1e3"])
def test_int_coercion_rejects_lossy_or_odd_values(raw):
    class M(BaseModel):
        n = Field(int)
    with pytest.raises(ValidationError):
        M(n=raw)


def test_strict_mode_disables_coercion():
    class M(BaseModel):
        n = Field(int, strict=True)
        f = Field(float, strict=True)
    assert M(n=3, f=1).f == 1.0                           # int is still a valid float
    with pytest.raises(ValidationError) as e:
        M(n="3", f="1.5")
    assert err(e) == ["f: expected a number", "n: expected an integer"]


def test_str_never_swallows_numbers_and_bool_is_not_an_int():
    class M(BaseModel):
        s = Field(str)
        n = Field(int)
    with pytest.raises(ValidationError) as e:
        M(s=123, n=True)
    assert err(e) == ["n: expected an integer, got a bool", "s: expected a string"]


def test_bool_and_float_coercion():
    class M(BaseModel):
        b = Field(bool)
        f = Field(float)
    m = M(b="yes", f="2.5")
    assert m.b is True and m.f == 2.5
    assert M(b=0, f=3).b is False
    for bad in ({"b": "maybe", "f": 1}, {"b": True, "f": "nan"}, {"b": True, "f": float("inf")}):
        with pytest.raises(ValidationError):
            M(**bad)


def test_none_is_rejected_unless_nullable():
    class M(BaseModel):
        a = Field(int)
        b = Field(int, nullable=True)
    with pytest.raises(ValidationError) as e:
        M(a=None, b=None)
    assert err(e) == ["a: must not be null"]


def test_custom_validators():
    def even(v):
        if v % 2:
            raise ValueError("must be even")
    def positive(v):
        return v > 0
    class M(BaseModel):
        n = Field(int, validators=[even, positive])
    assert M(n=4).n == 4
    with pytest.raises(ValidationError) as e:
        M(n=3)
    assert "n: must be even" in err(e)
    with pytest.raises(ValidationError) as e:
        M(n=-2)
    assert "n: failed positive" in err(e)


# ---- nesting and collections -------------------------------------------------------
def test_deep_nesting_and_list_of_models():
    class Order(BaseModel):
        user = Field(User)
        items = Field(list[Address])
    o = Order(user=GOOD, items=[{"street": "a", "city": "b"}, Address(street="c", city="d")])
    assert o.items[0].city == "b" and o.items[1].street == "c"
    with pytest.raises(ValidationError) as e:
        Order(user={**GOOD, "address": {"street": "", "city": 1}}, items=[{"street": "a"}, "nope"])
    assert err(e) == ["items.0.city: field required", "items.1: expected an object for Address",
                      "user.address.city: expected a string", "user.address.street: length must be >= 1"]


def test_model_instance_is_accepted_and_wrong_container_rejected():
    u = User(**{**GOOD, "address": Address(street="s", city="c")})
    assert u.address.city == "c"
    with pytest.raises(ValidationError) as e:
        User(**{**GOOD, "tags": "abc"})
    assert err(e) == ["tags: expected a list"]


def test_hostile_deep_nesting_becomes_a_validation_error_not_a_crash():
    class Node(BaseModel):
        child = Field("Node", default=None, nullable=True)
    Node.child.type_ = Node
    deep: dict = {}
    cur = deep
    for _ in range(5000):
        cur["child"] = {}
        cur = cur["child"]
    with pytest.raises(ValidationError) as e:
        Node(**deep)
    assert any("nesting too deep" in str(x) for x in e.value.errors)


def test_nesting_limit_is_enforced_before_python_runs_out_of_stack():
    class Node(BaseModel):
        child = Field(dict, default=None, nullable=True)
    Node.child.type_ = Node
    def nested(levels):
        d: dict = {}
        cur = d
        for _ in range(levels):
            cur["child"] = {}
            cur = cur["child"]
        return d
    Node(**nested(20))                                    # within the limit
    with pytest.raises(ValidationError) as e:
        Node(**nested(40))                                # far below the recursion limit, over MAX_DEPTH
    assert any("nesting too deep" in str(x) for x in e.value.errors)


def test_dump_roundtrip_and_equality_and_inheritance():
    u = User(**GOOD)
    assert User(**u.model_dump()) == u
    class Admin(User):
        level = Field(int, default=1)
    a = Admin(**GOOD, level="3")
    assert a.level == 3 and set(Admin._fields) == set(User._fields) | {"level"}
    assert "level" not in User._fields                   # the parent is unaffected


def test_both_default_and_factory_rejected():
    with pytest.raises(TypeError):
        Field(int, default=1, default_factory=int)
