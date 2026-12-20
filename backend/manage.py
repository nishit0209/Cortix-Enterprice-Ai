#!/usr/bin/env python
import os
import sys

# Commands that change the database schema. They need the migrator role (owner of the tables); everything else,
# the web server included, keeps the restricted app role, which cannot ALTER or DROP tables. An explicit
# DJANGO_DB_ROLE in the environment still wins.
SCHEMA_COMMANDS = {"migrate"}


def main() -> None:
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "nexora.settings.dev")
    if len(sys.argv) > 1 and sys.argv[1] in SCHEMA_COMMANDS:
        os.environ.setdefault("DJANGO_DB_ROLE", "migrator")
    from django.core.management import execute_from_command_line

    execute_from_command_line(sys.argv)


if __name__ == "__main__":
    main()
