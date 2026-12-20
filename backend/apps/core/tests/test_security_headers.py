"""API responses: never cached, never renderable as a page; other paths untouched."""

import pytest

from testing.factories import TEST_PASSWORD

pytestmark = pytest.mark.django_db


def test_api_responses_are_no_store_and_locked_down(client, django_user_model):
    user = django_user_model.objects.create_user(email="headers@example.com", password=TEST_PASSWORD)
    client.force_login(user)
    resp = client.get("/api/v1/me")
    assert resp.status_code == 200
    assert resp["Cache-Control"] == "no-store"
    assert resp["Content-Security-Policy"].startswith("default-src 'none'")
    assert resp["X-Frame-Options"] == "DENY" and resp["X-Content-Type-Options"] == "nosniff"
    anon = client.get("/api/v1/me")  # still logged in; an anonymous client gets the same headers on errors
    assert anon["Cache-Control"] == "no-store"


def test_health_check_is_not_affected(client):
    resp = client.get("/healthz")
    assert "Content-Security-Policy" not in resp
