import json
import click
from click.introspect import introspect_command


def test_leaf_command_introspection():
    @click.command("build")
    @click.option("--count", "-c", type=int, default=3, show_default=True)
    @click.option("--secret", hidden=True, envvar="BUILD_SECRET")
    @click.argument("target", type=click.Path())
    def build(count, secret, target):
        """Build a target artifact."""

    spec = introspect_command(build)
    assert spec["name"] == "build"
    assert spec["is_group"] is False
    assert spec["help"] == "Build a target artifact."
    assert spec["subcommands"] == {}

    by_name = {p["name"]: p for p in spec["params"]}
    assert by_name["count"]["kind"] == "option"
    assert "--count" in by_name["count"]["opts"]
    assert by_name["count"]["default"] == 3
    assert by_name["secret"]["hidden"] is True
    assert by_name["secret"]["envvar"] == "BUILD_SECRET"
    assert by_name["target"]["kind"] == "argument"
    assert by_name["target"]["required"] is True
    json.dumps(spec)


def test_nested_group_and_callable_default():
    def dynamic_default():
        return "auto"

    @click.group("cli")
    @click.option("--verbose", is_flag=True, default=False)
    def cli(verbose):
        """Root CLI."""

    @cli.group("db")
    def db():
        """Database tools."""

    @db.command("migrate")
    @click.option("--tag", default=dynamic_default)
    def migrate(tag):
        """Run migrations."""

    spec = introspect_command(cli)
    assert spec["is_group"] is True
    assert "db" in spec["subcommands"]
    db_spec = spec["subcommands"]["db"]
    assert db_spec["is_group"] is True
    assert "migrate" in db_spec["subcommands"]
    mig_spec = db_spec["subcommands"]["migrate"]
    assert mig_spec["params"][0]["default"] is None
    json.dumps(spec)
