"""Root-path serving checks for the fully ported Vue workbench (TASK-085)."""
import importlib.util
import json
import threading
import unittest
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('task085_lab_server', ROOT / 'scripts/serve_lab.py')
lab = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lab)


class FullPortServerTests(unittest.TestCase):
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

    def test_root_serves_vue_port_of_the_workbench(self):
        status, headers, body = self.get('/')
        self.assertEqual(status, 200)
        text = body.decode('utf-8')
        self.assertIn('id="app"', text)
        self.assertIn('type="module"', text)
        self.assertNotIn('<div class="workspace">', text, 'shell is rendered client-side by Vue')

    def test_root_content_api_and_legacy_pages(self):
        _, _, content = self.get('/content/demo-content.json')
        self.assertEqual(len(json.loads(content)['routes']), 3)
        _, _, health = self.get('/api/health')
        self.assertIn('configured', json.loads(health))
        _, headers, case = self.get('/case.html')
        self.assertIn('text/html', headers.get_content_type())
        self.assertIn(b'FlavoGlycoLab', case)
        _, _, molecule = self.get('/assets/molecules/isoquercitrin-2d.svg')
        self.assertIn(b'<svg', molecule)

    def test_lab_entry_still_served_for_regression(self):
        _, _, body = self.get('/lab/')
        self.assertIn(b'src="/course-entry.js"', body)
        _, _, script = self.get('/lab/course-entry.js')
        self.assertIn(b'location.replace', script)
        _, _, health = self.get('/lab/api/health')
        self.assertIn('configured', json.loads(health))


if __name__ == '__main__':
    unittest.main()
