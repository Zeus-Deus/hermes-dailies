import unittest
from pathlib import Path


class PackageTest(unittest.TestCase):
    def test_unified_package(self):
        root = Path(__file__).resolve().parents[1]
        for path in ('feed.py', '__init__.py', 'plugin.yaml', 'dashboard/manifest.json',
                     'dashboard/plugin_api.py', 'desktop/plugin.js'):
            with self.subTest(path=path):
                self.assertTrue((root / path).is_file())

    def test_draft_only(self):
        pane = Path(__file__).resolve().parents[1] / 'desktop/plugin.js'
        code = pane.read_text() if pane.exists() else ''
        self.assertIn('host.composer.insertText(', code)
        self.assertNotIn('host.composer.submit(', code)
        self.assertNotIn('host.composer.setDraft(', code)
        self.assertNotIn('hermesDesktop', code)
