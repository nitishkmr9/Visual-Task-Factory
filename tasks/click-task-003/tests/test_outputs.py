import click
from click.help_audit import audit_command_help


def test_clean_cli_passes_help_audit():
    @click.group("app")
    @click.option("--verbose", "-v", is_flag=True, help="Enable verbose logging.")
    def app(verbose):
        """Clean CLI application."""

    @app.command("run")
    @click.option("--workers", "-w", default=2, help="Number of worker threads.")
    def run(workers):
        """Run workload."""

    report = audit_command_help(app, width=80)
    assert report["missing_help_options"] == []
    assert report["duplicate_flags"] == []
    assert report["exceeds_width"] is False
    assert report["passed"] is True


def test_detects_missing_help_and_duplicate_flags():
    @click.group("bad")
    @click.option("--verbose", "-v", is_flag=True, help="Verbose output.")
    @click.option("--version-flag", "-v", is_flag=True)
    def bad(verbose, version_flag):
        """CLI with defects."""

    @bad.command("sub")
    @click.option("--silent", is_flag=True)
    def sub(silent):
        """Subcommand."""

    report = audit_command_help(bad, width=80)
    assert "bad:version_flag" in report["missing_help_options"]
    assert "bad.sub:silent" in report["missing_help_options"]
    assert "-v" in report["duplicate_flags"]
    assert report["passed"] is False
