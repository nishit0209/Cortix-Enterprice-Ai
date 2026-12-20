import time
import uuid
from contextvars import ContextVar

from django.conf import settings
from django.contrib.auth import logout

request_id_var: ContextVar[str] = ContextVar("request_id", default="")


class RequestIdMiddleware:
    """Attach X-Request-ID to every request/response (accepts a client-supplied UUID)."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        rid = request.headers.get("X-Request-ID", "")
        try:
            rid = str(uuid.UUID(rid))
        except ValueError:
            rid = str(uuid.uuid4())
        request.request_id = rid
        token = request_id_var.set(rid)
        try:
            response = self.get_response(request)
        finally:
            request_id_var.reset(token)
        response["X-Request-ID"] = rid
        return response


class SessionTimeoutMiddleware:
    """Idle + absolute session timeouts (security).

    * Idle: the session cookie lives SESSION_COOKIE_AGE (1 hour) from the LAST request. Close the site and the session
      ends an hour later; while the app is open its requests keep extending it. To avoid a database write on every
      request, the expiry is pushed forward at most once per SESSION_REFRESH_EVERY (5 minutes).
    * Absolute: SESSION_ABSOLUTE_TIMEOUT (12 hours) after login the session ends even if it was used all the time.
    An expired session is logged out, so the API answers 401 and the app sends the user to the login page.
    Place after AuthenticationMiddleware.
    """

    LOGIN_AT = "_session_login_at"
    REFRESHED_AT = "_session_refreshed_at"

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        user = getattr(request, "user", None)
        if user is not None and user.is_authenticated:
            now = int(time.time())
            session = request.session
            login_at = session.get(self.LOGIN_AT)
            absolute = int(getattr(settings, "SESSION_ABSOLUTE_TIMEOUT", 12 * 3600))
            if login_at is None:
                session[self.LOGIN_AT] = now
                session[self.REFRESHED_AT] = now
            elif absolute and now - int(login_at) > absolute:
                logout(request)  # flushes the session; this request continues as anonymous -> 401
            elif now - int(session.get(self.REFRESHED_AT) or 0) >= int(getattr(settings, "SESSION_REFRESH_EVERY", 300)):
                session[self.REFRESHED_AT] = now  # modified -> saved with a fresh SESSION_COOKIE_AGE expiry
        return self.get_response(request)


def start_session_clock(sender, request, user, **kwargs) -> None:
    """`user_logged_in` receiver: every login starts a fresh absolute (12 h) and idle (1 h) window."""
    if request is not None and hasattr(request, "session"):
        now = int(time.time())
        request.session[SessionTimeoutMiddleware.LOGIN_AT] = now
        request.session[SessionTimeoutMiddleware.REFRESHED_AT] = now


class ApiSecurityHeadersMiddleware:
    """API responses carry private tenant data and are never HTML for a browser to render:
    * Cache-Control: no-store unless the view chose a policy (no copies in shared caches or the browser's disk cache);
    * a CSP that allows nothing, so a response opened directly in a tab can never run script or be framed."""

    API_CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        if request.path.startswith("/api/"):
            if "Cache-Control" not in response:
                response["Cache-Control"] = "no-store"
            response.setdefault("Content-Security-Policy", self.API_CSP)
            response.setdefault("Cross-Origin-Resource-Policy", "same-origin")
        return response
