"""Behavioral checks for the Vue entry and same-origin compatibility routes."""
import importlib.util
import json
import threading
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('task083_lab_server', ROOT / 'scripts/serve_lab.py')
lab = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lab)


class IntegratedServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = lab.LabServer(('127.0.0.1', 0))
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.base = 'http://127.0.0.1:%d' % cls.server.server_port

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()

    def get(self, path):
        with urlopen(self.base + path, timeout=10) as response:
            return response.status, response.headers, response.read()

    def test_vue_entry_and_lab_compatibility_shell_are_distinct(self):
        self.assertTrue((ROOT / 'portal/dist/index.html').is_file(), '先构建 Vue 门户')
        status, _, root = self.get('/')
        self.assertEqual(status, 200)
        self.assertIn(b'<script', root)
        _, _, original = self.get('/lab/')
        self.assertIn(b'FlavoLab', original)
        self.assertIn(b'src="/course-entry.js"', original)
        self.assertIn(b'href="/#/experiments"', original)
        self.assertNotEqual(root, original)

    def test_lab_relative_assets_and_api(self):
        _, headers, script = self.get('/lab/course-entry.js')
        self.assertIn('javascript', headers.get_content_type())
        self.assertIn(b'location.replace', script)
        _, _, content = self.get('/lab/content/demo-content.json')
        self.assertEqual(len(json.loads(content)['routes']), 3)
        _, _, health = self.get('/lab/api/health')
        self.assertIn('configured', json.loads(health))
        _, _, legacy_image = self.get('/assets/molecules/isoquercitrin-2d.svg')
        self.assertIn(b'<svg', legacy_image)

    def test_paper_and_path_boundaries(self):
        _, headers, _ = self.get('/lab/api/paper/Pei2019')
        self.assertEqual(headers.get_content_type(), 'application/pdf')
        with self.assertRaises(HTTPError) as e:
            self.get('/lab/%2e%2e/PROJECT.md')
        self.assertEqual(e.exception.code, 404)

    def test_lab_post_reaches_api(self):
        request = Request(self.base + '/lab/api/tutor', data=b'{}',
                          headers={'Content-Type': 'application/json'}, method='POST')
        with self.assertRaises(HTTPError) as e:
            urlopen(request, timeout=10)
        self.assertNotEqual(e.exception.code, 404)


if __name__ == '__main__':
    unittest.main()
