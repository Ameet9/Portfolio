import threading
import time
from typing import Optional, Protocol

import pytest

from injectopy import (CircularDependencyError, Container, DIError, UnresolvableError, injectable, default_container)


class EmailClient:
    def send(self, to, body): raise RuntimeError("real email")

class SmtpEmailClient(EmailClient):
    def send(self, to, body): return f"smtp:{to}"

class FakeEmailClient(EmailClient):
    def __init__(self): self.sent = []
    def send(self, to, body): self.sent.append(to); return "fake"

class Config:
    def __init__(self, host="localhost"): self.host = host

class Repo:
    def __init__(self, cfg: Config): self.cfg = cfg

class Service:
    def __init__(self, repo: Repo, email: EmailClient): self.repo, self.email = repo, email

class Controller:
    def __init__(self, service: Service): self.service = service

class Handler:                                   # 3 levels above the leaf dependency: Handler -> Controller -> Service -> EmailClient
    def __init__(self, controller: Controller): self.controller = controller
    def run(self, user): return self.controller.service.email.send(user, "hi")


def test_auto_wires_a_class_graph_from_type_hints():
    c = Container().register(EmailClient, SmtpEmailClient)
    h = c.resolve(Handler)
    assert isinstance(h.controller.service.email, SmtpEmailClient)
    assert h.controller.service.repo.cfg.host == "localhost"           # unregistered concrete class auto-built, default used


def test_swapping_only_the_bottom_dependency_needs_no_change_to_the_classes_in_between():
    fake = FakeEmailClient()
    c = Container().register_instance(EmailClient, fake)
    assert c.resolve(Handler).run("a@x.com") == "fake" and fake.sent == ["a@x.com"]
    prod = Container().register(EmailClient, SmtpEmailClient)
    assert prod.resolve(Handler).run("a@x.com") == "smtp:a@x.com"


def test_transient_builds_fresh_each_time_singleton_once():
    c = Container().register(Repo, lifetime="transient").register(Config, lifetime="singleton")
    assert c.resolve(Repo) is not c.resolve(Repo)
    assert c.resolve(Config) is c.resolve(Config)
    assert c.resolve(Repo).cfg is c.resolve(Repo).cfg                    # transients share the singleton they depend on


def test_register_instance_returns_that_exact_object():
    cfg = Config("db.prod"); c = Container().register_instance(Config, cfg)
    assert c.resolve(Config) is cfg and c.resolve(Repo).cfg is cfg


def test_reregistering_replaces_the_cached_singleton():
    c = Container().register(EmailClient, SmtpEmailClient, "singleton")
    first = c.resolve(EmailClient)
    c.register(EmailClient, FakeEmailClient, "singleton")
    assert isinstance(c.resolve(EmailClient), FakeEmailClient) and c.resolve(EmailClient) is not first


def test_factory_functions_can_be_implementations():
    c = Container().register(Config, lambda: Config("from-factory"), "singleton")
    assert c.resolve(Config).host == "from-factory"

    def make_repo(cfg: Config) -> Repo:
        return Repo(cfg)
    c.register(Repo, make_repo)
    assert c.resolve(Repo).cfg.host == "from-factory"


class A:
    def __init__(self, b: "B"): self.b = b
class B:
    def __init__(self, c: "C"): self.c = c
class C:
    def __init__(self, a: A): self.a = a

def test_cycles_are_detected_with_the_whole_chain_and_do_not_poison_later_resolves():
    c = Container()
    with pytest.raises(CircularDependencyError, match="A -> B -> C -> A"):
        c.resolve(A)
    assert isinstance(c.resolve(Config), Config)                            # the 'resolving' stack was unwound
    with pytest.raises(CircularDependencyError):
        c.resolve(B)


class NeedsPrimitive:
    def __init__(self, name: str): self.name = name

def test_unresolvable_parameters_give_a_helpful_error():
    with pytest.raises(UnresolvableError, match="name.*NeedsPrimitive"):
        Container().resolve(NeedsPrimitive)


class Wrapper:
    def __init__(self, svc: NeedsPrimitive): self.svc = svc

def test_error_names_the_chain_that_led_to_it():
    with pytest.raises(UnresolvableError, match="Wrapper -> NeedsPrimitive"):
        Container().resolve(Wrapper)


class WithOptional:
    def __init__(self, cfg: Optional[Config] = None, n: int = 3): self.cfg, self.n = cfg, n

def test_optional_and_builtin_defaults_are_left_alone():
    w = Container().resolve(WithOptional)
    assert w.cfg is None and w.n == 3


def test_validation_of_registration_arguments():
    c = Container()
    with pytest.raises(ValueError): c.register(Config, lifetime="forever")
    with pytest.raises(TypeError): c.register("Config")                      # type: ignore[arg-type]
    with pytest.raises(TypeError): c.register(Config, 42)                    # type: ignore[arg-type]
    with pytest.raises(DIError): c.resolve(list[int])                        # type: ignore[arg-type]


def test_injectable_decorator_registers_on_import_with_lifetime_and_interface():
    c = Container()

    @injectable(container=c, lifetime="singleton", interface=EmailClient)
    class DecoratedClient(EmailClient):
        pass

    @injectable(container=c)
    class Bare:
        def __init__(self, email: EmailClient): self.email = email

    assert c.resolve(Bare).email is c.resolve(EmailClient) and isinstance(c.resolve(EmailClient), DecoratedClient)
    before = set(default_container._regs)

    @injectable
    class OnDefault: pass

    assert OnDefault in default_container._regs and OnDefault not in before


def test_singletons_are_created_once_even_when_resolved_from_many_threads():
    created = []
    class Slow:
        def __init__(self): time.sleep(0.02); created.append(1)
    c = Container().register(Slow, lifetime="singleton")
    got = []
    ts = [threading.Thread(target=lambda: got.append(c.resolve(Slow))) for _ in range(32)]
    [t.start() for t in ts]; [t.join() for t in ts]
    assert len(created) == 1 and len({id(x) for x in got}) == 1


def test_resolving_stack_is_per_thread():
    """While thread 1 is inside Blocker's constructor, thread 2 resolving Blocker must not look circular."""
    gate, done, calls = threading.Event(), threading.Event(), []
    class Blocker:
        def __init__(self):
            calls.append(1)
            if len(calls) == 1:
                gate.set(); done.wait(2)
    c = Container()
    t = threading.Thread(target=lambda: c.resolve(Blocker)); t.start()
    gate.wait(2)
    assert isinstance(c.resolve(Blocker), Blocker)
    done.set(); t.join()
