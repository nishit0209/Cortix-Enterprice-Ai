"""Session timeouts: 1 hour idle (sliding, refreshed at most every 5 minutes) and 12 hours absolute."""

import time

import pytest
from django.test import override_settings

from apps.core.middleware import SessionTimeoutMiddleware as M
from testing.factories import TEST_PASSWORD

pytestmark = pytest.mark.django_db

ME = "/api/v1/me"


@pytest.fixture
def client_user(client, django_user_model):
    user = django_user_model.objects.create_user(email="timeout@example.com", password=TEST_PASSWORD)
    client.force_login(user)
    return client


def _set(client, **values):
    s = client.session
    for k, v in values.items():
        s[k] = v
    s.save()


def test_settings_are_one_hour_idle_and_twelve_hours_absolute(settings):
    assert settings.SESSION_COOKIE_AGE == 3600
    assert settings.SESSION_ABSOLUTE_TIMEOUT == 12 * 3600
    assert "apps.core.middleware.SessionTimeoutMiddleware" in settings.MIDDLEWARE


def test_login_starts_the_clock(client, django_user_model):
    django_user_model.objects.create_user(email="clock@example.com", password=TEST_PASSWORD)
    client.get("/api/v1/auth/csrf")
    resp = client.post("/api/v1/auth/login", {"email": "clock@example.com", "password": TEST_PASSWORD},
                       content_type="application/json")
    assert resp.status_code == 200, resp.content
    assert abs(client.session[M.LOGIN_AT] - time.time()) < 5


def test_active_session_slides_but_not_on_every_request(client_user):
    now = int(time.time())
    _set(client_user, **{M.LOGIN_AT: now - 600, M.REFRESHED_AT: now - 30})
    assert client_user.get(ME).status_code == 200
    assert client_user.session[M.REFRESHED_AT] == now - 30  # refreshed 30 s ago: no write
    _set(client_user, **{M.REFRESHED_AT: now - 400})
    resp = client_user.get(ME)
    assert resp.status_code == 200
    assert client_user.session[M.REFRESHED_AT] >= now  # older than 5 min: pushed forward
    cookie = resp.cookies.get("sessionid") or next(iter(resp.cookies.values()), None)
    assert cookie is not None and int(cookie["max-age"]) == 3600


def test_absolute_timeout_logs_out(client_user):
    now = int(time.time())
    _set(client_user, **{M.LOGIN_AT: now - 13 * 3600, M.REFRESHED_AT: now - 60})
    assert client_user.get(ME).status_code == 401
    assert client_user.get(ME).status_code == 401  # stays logged out


@override_settings(SESSION_ABSOLUTE_TIMEOUT=0)
def test_absolute_timeout_can_be_switched_off(client_user):
    _set(client_user, **{M.LOGIN_AT: int(time.time()) - 100 * 3600})
    assert client_user.get(ME).status_code == 200
