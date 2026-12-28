"""Regression checks for the portable adaptive-planning instructions.

These check packaging and mandatory guardrails, not live agent behavior.
"""
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CANONICAL = ROOT / "skills/kei-github"
PLUGIN = ROOT / "plugins/kei-github/skills/kei-github"


class AdaptivePlanningTests(unittest.TestCase):
    def test_routing_and_bundle_parity(self):
        route = CANONICAL / "SKILL.md"
        guide = Path("references/adaptive-planning.md")
        self.assertIn(f"({guide.as_posix()})", route.read_text())
        for path in (Path("SKILL.md"), guide):
            self.assertEqual((CANONICAL / path).read_bytes(), (PLUGIN / path).read_bytes())

    def test_capacity_and_safe_continuation_contract(self):
        guide = (CANONICAL / "references/adaptive-planning.md").read_text()
        for phrase in (
            "Single session (default)", "Single account, multiple sessions", "Multiple accounts",
            "Each account authenticates independently", "same Issue/code",
            "last verified available state", "conditional claim rules",
            "no takeover by age", "Do not add a new transfer protocol",
            "Planning is read-only", "FULL SHA or unknown",
        ):
            with self.subTest(phrase=phrase):
                self.assertIn(phrase, guide)
        self.assertIn("@Kei GitHub lanjutkan", guide)
        self.assertIn("Jangan ambil klaim aktif, merge, deploy", guide)

    def test_integrated_approval_and_version_boundaries(self):
        route = (CANONICAL / "SKILL.md").read_text()
        guide = (CANONICAL / "references/adaptive-planning.md").read_text()
        self.assertIn("(references/approvals.md)", route)
        self.assertIn("(approvals.md)", guide)
        self.assertIn("(coordination.md#version-checkpoint)", guide)
        self.assertIn("does not transfer authorization", guide)
        self.assertIn("is not an installed-version change", guide)
        self.assertIn("without duplicate confirmation", guide)
        self.assertIn("persetujuan scope yang masih berlaku", guide)
        self.assertIn("install --auto-update=stable",
                      (CANONICAL / "references/setup.md").read_text())
        self.assertIn("pending-host-action",
                      (CANONICAL / "references/coordination.md").read_text())


if __name__ == "__main__":
    unittest.main()
