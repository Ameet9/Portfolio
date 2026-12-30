from pyschema import BaseModel, Field, ValidationError


class Address(BaseModel):
    street = Field(str, min_length=1)
    city = Field(str)


class User(BaseModel):
    name = Field(str, min_length=1)
    age = Field(int, ge=0, le=150)
    address = Field(Address)


print("1. valid, with a plain dict for the nested address and a string for the int:")
u = User(name="Ada", age="36", address={"street": "1 Main St", "city": "London"})
print("  ", u, "| address is a", type(u.address).__name__)

print("\n2. several problems at once, one combined error with paths:")
try:
    User(name="", age="old", address={"street": "x"})
except ValidationError as e:
    print(e)

print("\n3. validation also runs on assignment:")
try:
    u.age = 999
except ValidationError as e:
    print(e)
print("   age is still", u.age)
