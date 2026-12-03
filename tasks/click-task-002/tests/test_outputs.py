import click
from click.env_utils import resolve_option_env


def test_envvar_precedence_and_secret_masking():
    @click.command()
    @click.option("--host", envvar=["PRIMARY_HOST", "FALLBACK_HOST"])
    @click.option("--port", default=8080)
    @click.option("--api-token", envvar="APP_API_TOKEN")
    def serve(host, port, api_token):
        pass

    resolved = resolve_option_env(
        serve,
        environ={
            "FALLBACK_HOST": "127.0.0.1",
            "PRIMARY_HOST": "0.0.0.0",
            "MYAPP_PORT": "9000",
            "APP_API_TOKEN": "tok_live_12345",
        },
        auto_envvar_prefix="MYAPP",
    )

    assert resolved["host"]["source_envvar"] == "PRIMARY_HOST"
    assert resolved["host"]["value"] == "0.0.0.0"
    assert resolved["host"]["masked"] is False

    assert resolved["port"]["source_envvar"] == "MYAPP_PORT"
    assert resolved["port"]["value"] == "9000"
    assert resolved["port"]["masked"] is False

    assert resolved["api_token"]["source_envvar"] == "APP_API_TOKEN"
    assert resolved["api_token"]["masked"] is True
    assert resolved["api_token"]["value"] == "***REDACTED***"


def test_unset_secret_remains_none():
    @click.command()
    @click.option("--db-password", envvar="DB_PASSWORD")
    def connect(db_password):
        pass

    resolved = resolve_option_env(connect, environ={})
    assert resolved["db_password"]["source_envvar"] is None
    assert resolved["db_password"]["masked"] is True
    assert resolved["db_password"]["value"] is None
