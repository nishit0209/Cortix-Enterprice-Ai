"""Rename an organization (its URL slug and name) and, optionally, a login email.

    python manage.py rebrand_workspace --from nexora-demo --slug cortix --name "Cortix"
    python manage.py rebrand_workspace --from nexora-demo --slug cortix --name "Cortix" \
        --email-from demo@nexora.local --email-to admin@cortix.local

The org keeps its id, so every dataset, model, dashboard and member stays attached; only the URL changes
(/o/<old slug>/... -> /o/<new slug>/...); saved notification links are moved to the new address. A changed email changes the login; the password stays the same.
Afterwards it lists other names (datasets, dashboards, models, ...) that still contain "nexora" or "demo", so you can
rename them in the app. Runs through the platform (ops) connection and writes a platform audit event.
"""

from __future__ import annotations

import re

from django.core.management.base import BaseCommand, CommandError
from django.db import connections, transaction

OPS = "ops"
SLUG_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,48}[a-z0-9])?$")
WORDS = ("nexora", "demo")


class Command(BaseCommand):
    help = "Rename an organization's URL slug and name (and optionally a login email)."

    def add_arguments(self, parser):
        parser.add_argument("--from", dest="old_slug", required=True, help="Current org slug, e.g. nexora-demo.")
        parser.add_argument("--slug", required=True, help="New org slug, e.g. cortix (lowercase letters, digits, -).")
        parser.add_argument("--name", required=True, help='New org name, e.g. "Cortix".')
        parser.add_argument("--email-from", default=None, help="Login email to change (optional).")
        parser.add_argument("--email-to", default=None, help="New login email (optional).")

    def handle(self, *args, old_slug, slug, name, email_from, email_to, **opts):
        from django.db.models import Value
        from django.db.models.functions import Replace

        from apps.accounts.models import User
        from apps.core.models import Notification
        from apps.orgs.models import Organization
        from apps.platform_admin.services import platform_audit

        slug, name = slug.strip().lower(), name.strip()
        if not SLUG_RE.match(slug):
            raise CommandError("The new slug may only use lowercase letters, digits and '-' (max 50).")
        if not name:
            raise CommandError("The new name cannot be empty.")
        if bool(email_from) != bool(email_to):
            raise CommandError("Give both --email-from and --email-to, or neither.")

        orgs = Organization.objects.using(OPS)
        org = orgs.filter(slug=old_slug).first()
        if org is None:
            known = ", ".join(orgs.values_list("slug", flat=True)) or "none"
            raise CommandError(f"No organization with slug {old_slug!r}. Existing slugs: {known}.")
        if slug != org.slug and orgs.filter(slug=slug).exists():
            raise CommandError(f"The slug {slug!r} is already used by another organization.")

        users = User.objects.using(OPS)
        user = None
        if email_from:
            email_from, email_to = email_from.strip().lower(), email_to.strip().lower()
            user = users.filter(email=email_from).first()
            if user is None:
                raise CommandError(f"No user with email {email_from!r}.")
            if email_to != email_from and users.filter(email=email_to).exists():
                raise CommandError(f"The email {email_to!r} is already used by another user.")

        before = {"slug": org.slug, "name": org.name}
        with transaction.atomic(using=OPS):
            orgs.filter(id=org.id).update(slug=slug, name=name)
            if user is not None:
                full_name = user.full_name
                for w in WORDS:
                    full_name = re.sub(rf"\b{w}\b", "", full_name, flags=re.IGNORECASE)
                full_name = " ".join(full_name.split()) or "Cortix Admin"
                users.filter(id=user.id).update(email=email_to, full_name=full_name)
            # saved notification links that carry the old address (/o/<old slug>/...) open the new one
            notes = Notification.unscoped.using(OPS)
            moved = notes.filter(link__startswith=f"/o/{before['slug']}/").update(
                link=Replace("link", Value(f"/o/{before['slug']}/"), Value(f"/o/{slug}/")))
            moved += notes.filter(link=f"/o/{before['slug']}").update(link=f"/o/{slug}")
            platform_audit("org.rebrand", target_type="orgs.organization", target_id=str(org.id),
                           metadata={"before": before, "after": {"slug": slug, "name": name},
                                     "email_changed": bool(user), "notification_links": moved})

        self.stdout.write(self.style.SUCCESS(f"Organization renamed: {before['slug']} -> {slug}, \"{name}\"."))
        self.stdout.write(f"  New address: http://localhost:3000/o/{slug}/dashboard")
        self.stdout.write(f"  Notification links updated: {moved}")
        if user is not None:
            self.stdout.write(self.style.SUCCESS(f"Login email changed: {email_from} -> {email_to} (same password)."))
        self._report_leftovers(org.id)

    def _report_leftovers(self, org_id) -> None:
        """Names in this org's tables that still contain 'nexora' or 'demo' (report only, nothing is changed)."""
        with connections[OPS].cursor() as cur:
            cur.execute("""
                SELECT c.table_name FROM information_schema.columns c
                JOIN information_schema.columns o ON o.table_schema = c.table_schema AND o.table_name = c.table_name
                     AND o.column_name = 'org_id'
                WHERE c.table_schema = 'public' AND c.column_name = 'name'
                ORDER BY c.table_name""")
            tables = [r[0] for r in cur.fetchall()]
            found = []
            for table in tables:
                # table names come from information_schema above, never from input
                sql = f'SELECT name FROM "{table}" WHERE org_id = %s AND (name ILIKE %s OR name ILIKE %s) LIMIT 20'  # noqa: S608
                cur.execute(sql, [str(org_id), "%nexora%", "%demo%"])
                found += [(table, r[0]) for r in cur.fetchall()]
        if not found:
            self.stdout.write("No other names contain 'nexora' or 'demo'.")
            return
        self.stdout.write(self.style.WARNING("These names still contain 'nexora' or 'demo' (rename them in the app if you want):"))
        for table, value in found:
            self.stdout.write(f"  {table}: {value}")
