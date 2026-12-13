import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import tempfile
import unittest
import wave

import feed


def tone(path, sample=1):
    with wave.open(str(path), 'wb') as out:
        out.setparams((1, 1, 8000, 0, 'NONE', ''))
        out.writeframes(bytes([sample]) * 800)
    return path.read_bytes()


class FeedTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.home = Path(tmp.name)
        self.store = feed.Feed(self.home)

    def put(self, sid, sample=1, title='Entrance'):
        path = self.store.inbox(sid) / 'cue.wav'
        tone(path, sample)
        return self.store.publish(sid, path.name, title, 'Shorter chime')

    def test_root_collects_child_versions_while_running(self):
        self.store.identify('child', 'parent', 'Sound', 'test-model')
        first = self.put('child')
        self.assertEqual(self.put('child'), first)
        second = self.put('child', 2)
        restored = feed.Feed(self.home)
        items = restored.listing('parent')
        self.assertEqual([x['id'] for x in items], [second['id'], first['id']])
        self.assertEqual([x['version'] for x in items], [2, 1])
        self.assertEqual(items[0]['agent'], 'Sound')
        self.assertEqual(items[0]['model'], 'test-model')
        self.assertNotIn(str(self.home), json.dumps(items))
        self.assertNotEqual(restored.media('parent', first['id']), restored.media('parent', second['id']))
        self.assertEqual(restored.listing('other'), [])
        self.assertIsNone(restored.media('other', first['id']))

    def test_parallel_siblings_do_not_overwrite_one_another(self):
        def worker(n):
            sid = 'worker-' + str(n)
            self.store.identify(sid, 'team', sid, '')
            self.store.identify(sid, 'team', '', 'model')
            return self.put(sid, n)
        with ThreadPoolExecutor(4) as pool:
            ids = {x['id'] for x in pool.map(worker, range(1, 9))}
        self.assertEqual(len(ids), 8)
        self.assertEqual({x['id'] for x in self.store.listing('team')}, ids)
        with self.assertRaises(ValueError):
            self.store.identify('worker-1', 'other', '', '')

    def test_capture_is_not_a_file_reader(self):
        outside = self.home / 'elsewhere.wav'
        tone(outside)
        inbox = self.store.inbox('team')
        (inbox / 'link.wav').symlink_to(outside)
        (inbox / 'wrong.wav').write_bytes(b'not a sound')
        for name in ('link.wav', 'wrong.wav', '../../elsewhere.wav', str(outside)):
            with self.assertRaises((ValueError, OSError)):
                self.store.publish('team', name, 'Test')
        self.assertFalse(self.store.listing('team'))

    def test_duplicate_delivery_by_another_agent_is_not_a_new_milestone(self):
        self.store.identify('child', 'team', 'Lighting')
        first = self.put('child')
        self.assertEqual(self.put('team', title='Final pass'), first)
        self.assertEqual(len(self.store.listing('team')), 1)
        self.assertNotEqual(self.put('another'), first)
        self.assertEqual(self.put('child', 2)['version'], 2)
        self.assertEqual(self.put('child', 1)['version'], 3)  # deliberate rollback

    def test_page_boundary_and_resolve(self):
        first = self.put('team')
        for n in range(2, 64):
            self.put('team', n)
        newest = self.store.listing('team')
        self.assertEqual(len(newest), 60)
        older = self.store.listing('team', newest[-1]['seq'])
        self.assertEqual([x['version'] for x in older], [3, 2, 1])
        with self.assertRaises(ValueError):
            self.store.resolve('another', first['id'])
        found = self.store.resolve('team', first['id'])
        self.assertEqual(Path(found['path']).read_bytes(), self.store.media('team', first['id'])[1])

    def test_selected_tools_only(self):
        path = self.home / 'cache' / 'audio' / 'sample.wav'
        path.parent.mkdir(parents=True)
        tone(path)
        obj = json.dumps({'success': True, 'file_path': str(path)})
        for tool, result in [('terminal', obj), ('text_to_speech', 'MEDIA:' + str(path)),
                             ('text_to_speech', obj.replace('true', 'false'))]:
            self.store.observe(tool, result, 'team')
        self.assertFalse(self.store.listing('team'))
        self.store.observe('text_to_speech', obj, 'team')
        self.assertEqual(len(self.store.listing('team')), 1)
