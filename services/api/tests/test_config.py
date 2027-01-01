"""Tests for application settings."""

import pytest
from pydantic import ValidationError

from app.core.config import Settings


def test_production_refuses_the_default_secret() -> None:
    """A production start without a real SECRET_KEY fails."""
    with pytest.raises(ValidationError, match="SECRET_KEY"):
        Settings(ENVIRONMENT="production")


def test_production_accepts_a_real_secret() -> None:
    """A production start with its own SECRET_KEY works."""
    assert Settings(ENVIRONMENT="production", SECRET_KEY="x" * 32).ENVIRONMENT == "production"


def test_development_allows_the_default_secret() -> None:
    """Local development needs no configuration."""
    assert Settings(ENVIRONMENT="development").ENVIRONMENT == "development"
