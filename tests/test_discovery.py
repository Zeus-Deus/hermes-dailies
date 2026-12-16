import json
from pathlib import Path
import sqlite3
import tempfile
import time
import unittest

import feed
from test_review import picture


class Discovery(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.home = Path(tmp.name).resolve()
        self.folder = self.home / 'cache' / 'island' / 'previews'
        self.folder.mkdir(parents=True)
        self.feed = feed.Feed(self.home)
        self.feed.identify('main', model='studio')
        self.feed.identify('child', 'main', 'Light', 'mini')
        self.db = sqlite3.connect(self.home / 'state.db')
        self.addCleanup(self.db.close)
        self.db.executescript("""
            CREATE TABLE sessions(id TEXT PRIMARY KEY, parent_session_id TEXT, source TEXT, started_at REAL);
            CREATE TABLE messages(id INTEGER PRIMARY KEY, session_id TEXT, role TEXT,
                tool_calls TEXT, tool_call_id TEXT, tool_name TEXT, content TEXT, timestamp REAL);
            INSERT INTO sessions VALUES('main', NULL, 'gui', 1), ('child','main','subagent',1),
              ('other',NULL,'gui',1), ('stranger','main','subagent',1);
        """)

    def analyzed(self, path, sid='main', success=True, when=None, name='vision_analyze', result=None):
        key = str(self.db.execute('SELECT count(*) FROM messages').fetchone()[0])
        call = {'id': key, 'function': {'name': name, 'arguments': json.dumps({'image_url': str(path)})}}
        with self.db:
            self.db.execute("INSERT INTO messages VALUES(NULL,?,'assistant',?,NULL,NULL,NULL,?)",
                            (sid, json.dumps([call]), time.time()))
            self.db.execute("INSERT INTO messages VALUES(NULL,?,'tool',NULL,?,?,?,?)",
                            (sid, key, name, json.dumps(result or {'success':success}), when or time.time()))

    def sync(self, sid='main'):
        self.assertTrue(hasattr(self.feed, 'sync'), 'No discovery of completed render checks')
        return self.feed.sync(sid)

    def test_existing_and_live_render_checks_without_agent_requests(self):
        path = self.folder / 'beach_v01.jpg'
        picture(path)
        self.analyzed(path, 'child')
        before = self.db.total_changes
        self.sync()
        first, = self.feed.listing('main')
        self.assertEqual((first['agent'], first['model']), ('Light', 'mini'))
        self.assertEqual(self.feed.listing('child'), [])
        self.assertEqual(self.feed.listing('other'), [])
        self.assertNotIn(str(self.home), json.dumps(first))
        self.assertEqual(before, self.db.total_changes)
        self.assertEqual(self.db.execute('select count(*) from messages').fetchone()[0], 2)
        path2 = self.folder / 'beach_v02.jpg'
        picture(path2, 'red')
        self.analyzed(path2, 'child')
        self.sync()
        self.sync()
        self.assertEqual([x['version'] for x in self.feed.listing('main')], [2,1])
        self.assertEqual(self.feed.review('main')['total'], 1)

    def test_only_completed_owned_output_events(self):
        ok = self.folder.parent / 'scene' / 'view_00000.png'
        ok.parent.mkdir()
        picture(ok)
        self.analyzed(ok)
        for n, (folder, name) in enumerate([
                ('refs','input.jpg'), ('previews','private.jpg'), ('previews','screenshot.jpg'),
                ('work','random.jpg'), ('secrets','view_00000.png'), ('previews','ref09-map.jpg')]):
            bad = self.folder.parent / folder / name
            bad.parent.mkdir(exist_ok=True)
            picture(bad, (n * 25, 55, 190))
            self.analyzed(bad)
        other = self.folder / 'ocean.jpg'
        picture(other, 'green')
        self.analyzed(other, success=False)
        self.analyzed(other, 'stranger')
        self.analyzed(other, 'other')
        self.analyzed(other, when=999)
        self.analyzed(other, name='read_file')
        self.analyzed('https://example.invalid/previews/demo.jpg')
        self.analyzed(str(self.folder) + '/../previews/ocean.jpg')
        self.analyzed(self.home / 'outside.png')
        (self.folder / 'link.jpg').symlink_to(other)
        self.analyzed(self.folder / 'link.jpg')
        (self.home / 'cache' / 'mirror').symlink_to(self.folder.parent)
        self.analyzed(self.home / 'cache' / 'mirror' / 'previews' / 'ocean.jpg')
        self.sync()
        item, = self.feed.listing('main')
        self.assertIn('scene',item['title'].lower())
        self.assertEqual(self.feed.listing('other'), [])

    def test_batch_resume_replays_media_tools_and_hides_repeat_checks(self):
        from test_feed import tone
        for i in range(19):
            p = self.folder / f'wave-{i}.png'
            picture(p, 'navy')
            self.analyzed(p)
        near = self.folder / 'repeat.jpg'
        picture(near, 'navy', 99)
        self.analyzed(near)
        voice = self.home / 'cache' / 'audio' / 'rain.wav'
        voice.parent.mkdir()
        audio = tone(voice)
        self.analyzed(None, name='text_to_speech', result={'success':True, 'file_path':str(voice)})
        self.assertTrue(self.sync()['more'])
        self.feed = feed.Feed(self.home)
        self.assertFalse(self.sync()['more'])
        self.assertEqual(len(self.feed.listing('main')), 2)
        item = self.feed.listing('main')[0]
        self.assertEqual(self.feed.media('main', item['id']), ('audio/wav', audio))
        self.assertFalse(self.sync()['more'])

    def test_strict_scope_preserves_sibling_names_and_skips_failed_or_reused_ids(self):
        for folder, color in [('south','red'), ('north','blue')]:
            p = self.home / 'cache' / folder / 'renders' / 'cove.jpg'
            p.parent.mkdir(parents=True)
            picture(p, color)
            self.analyzed(p)
        secret = self.folder / 'missing.png'
        picture(secret, 'yellow')
        self.analyzed(secret)
        with self.db:
            self.db.execute("update messages set tool_call_id='old' where id=6")
        self.sync()
        self.assertEqual(self.feed.review('main')['total'],2)
        self.assertEqual(self.feed.listing('other'),[])

    def test_overwritten_checks_and_lookalikes_are_not_repeated(self):
        p = self.folder / 'cliffs.jpg'
        picture(p, quality=95)
        self.analyzed(p)
        self.sync()
        first = self.feed.listing('main')[0]
        raw = self.feed.media('main',first['id'])
        picture(p,quality=96)
        self.analyzed(p)
        self.sync()
        self.assertEqual(len(self.feed.listing('main')), 1)
        picture(p,'red')
        self.analyzed(p)
        self.sync()
        self.assertEqual([x['version'] for x in self.feed.listing('main')],[2,1])
        self.assertEqual(self.feed.media('main',first['id']),raw)

    def test_scoped_review_api_rejects_paths(self):
        import importlib.util
        import sys
        import types
        from unittest.mock import patch
        from fastapi import FastAPI
        from fastapi.testclient import TestClient
        module = Path(__file__).resolve().parents[1] / 'dashboard' / 'plugin_api.py'
        spec = importlib.util.spec_from_file_location('dailies_test_api', module)
        assert spec and spec.loader
        api = importlib.util.module_from_spec(spec)
        with patch.dict(sys.modules, hermes_constants=types.SimpleNamespace(get_hermes_home=lambda:self.home)):
            spec.loader.exec_module(api)
        app = FastAPI()
        app.include_router(api.router)
        client = TestClient(app)
        path = self.folder / 'beach.jpg'
        picture(path)
        self.analyzed(path)
        response = client.post('/sync', json={'session':'main'})
        self.assertEqual(response.status_code,200)
        self.assertEqual(response.json(), {'head':1,'more':False})
        self.assertEqual(client.post('/sync',json={'session':'main','path':str(path)}).status_code,422)
        self.assertEqual(client.post('/sync',json={'session':'other'}).json()['head'],0)
        self.assertEqual(client.get('/head?session=main').json()['head'],1)

    def test_catch_up_uses_actual_check_time_and_keeps_each_producer(self):
        when = (int(time.time()) // 900 + 1) * 900 + 10
        for i, color in enumerate(('navy','red','coral')):
            path = self.folder / f'wave-{i}.png'
            picture(path, color)
            self.analyzed(path, 'child' if i == 2 else 'main', when=when)
        self.sync()
        review = self.feed.review('main', highlights=True)
        self.assertEqual(review['total'], 2)
        self.assertEqual(review['creators'], 2)
        self.assertEqual(sum(len(x.get('related',[])) for x in review['items']), 1)
        self.assertEqual(self.feed.review('main')['total'], 3)
        self.assertEqual(self.feed.listing('main')[0]['created'], when)

    def test_media_recovery_skips_missing_first_clip_and_is_idempotent(self):
        from test_feed import tone
        voice = self.home / 'cache' / 'audio' / 'b.wav'
        voice.parent.mkdir()
        audio = tone(voice)
        self.analyzed(None, name='text_to_speech', result={
            'success': True, 'file_paths': [str(voice.with_name('missing.wav')), str(voice)]})
        self.sync()
        self.assertEqual(len(self.feed.listing('main')), 1)
        self.assertEqual(self.feed.media('main', self.feed.listing('main')[0]['id'])[1], audio)

    def test_compressed_rechecks_do_not_create_a_rollback(self):
        a, b = [self.folder / ('Palm_v0%d.png' % n) for n in (1, 2)]
        picture(a, 'green')
        picture(b, 'blue')
        self.analyzed(a)
        self.analyzed(b)
        self.sync()
        for i in range(14):
            path = self.folder / f'frame-{i}.png'
            picture(path, (i*16, 20, 190))
            self.analyzed(path)
        self.analyzed(a)
        self.sync()
        self.assertEqual([x['version'] for x in self.feed.listing('main') if x['title']=='Palm'], [2,1])

    def test_same_numbered_render_reused_elsewhere_cannot_cross_chats(self):
        import os
        import threading
        from concurrent.futures import ThreadPoolExecutor
        frame = self.folder / 'ocean.jpg'
        picture(frame)
        alias = self.folder / 'copy.jpg'
        os.link(frame, alias)
        self.analyzed(alias)
        barrier = threading.Barrier(2)
        def sync_once(_):
            barrier.wait()
            return self.sync()
        with ThreadPoolExecutor(2) as pool:
            list(pool.map(sync_once, range(2)))
        self.assertEqual(self.feed.listing('main'), [])
        alias.unlink()
        self.sync()
        self.assertEqual(self.feed.listing('main'), [])
        self.analyzed(frame)
        self.sync()
        self.assertEqual(len(self.feed.listing('main')), 1)
