import json
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
import tempfile
import time
import unittest
from unittest.mock import patch

import feed
from test_feed import tone
from test_review import picture

CLIP = bytes.fromhex('00000018') + b'ftypisom' + bytes(40)


class Posts(unittest.TestCase):
    """Files the main agent hands to the user with a MEDIA line."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        base = Path(tmp.name).resolve()
        self.home = base / 'home'
        self.home.mkdir()
        self.project = base / 'game' / 'Shots'
        self.project.mkdir(parents=True)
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
              ('other',NULL,'gui',1);
        """)

    def say(self, text, sid='main', role='assistant', when=None):
        with self.db:
            self.db.execute('INSERT INTO messages VALUES(NULL,?,?,NULL,NULL,NULL,?,?)',
                            (sid, role, text, when or time.time()))

    def drain(self, sid='main'):
        for _ in range(50):
            state = self.feed.sync(sid)
            if not state['more']:
                return state
        self.fail('Discovery never finished')

    def titles(self, sid='main'):
        return [x['title'] for x in self.feed.review(sid)['items']]

    def clip(self, name, extra=b''):
        path = self.project / name
        path.write_bytes(CLIP + extra)
        return path

    def test_images_and_videos_handed_to_the_user_are_collected(self):
        still = self.project / '03_golden-hall.png'
        raw = picture(still)
        film = self.clip('Ride along.mp4')
        self.say(f'Here is the hall.\n\nMEDIA:{still}\nMEDIA:{film}\n\nEnjoy.')
        self.drain()
        items = self.feed.review('main')['items']
        self.assertEqual({x['title'] for x in items}, {'Golden hall', 'Ride along'})
        self.assertEqual({x['origin'] for x in items}, {'posted'})
        self.assertEqual({x['agent'] for x in items}, {'Main agent'})
        self.assertNotIn(str(self.project), json.dumps(items))
        image = next(x for x in items if x['mime'] == 'image/png')
        self.assertEqual(self.feed.media('main', image['id']), ('image/png', raw))
        self.assertEqual(image['size'], len(raw))
        self.drain()
        self.assertEqual(len(self.feed.listing('main')), 2)
        self.assertEqual(self.feed.listing('other'), [])

    def test_only_the_main_agents_own_delivery_lines_count(self):
        path = self.project / 'hall.png'
        picture(path)
        line = f'MEDIA:{path}'
        self.say(line, role='user')
        self.say(line, role='tool')
        self.say(line, sid='child')
        self.say(line, sid='other')
        self.say(f'```\n{line}\n```\n> {line}\nUse `{line}` to share.\nSaved to {path}')
        self.say(f'MEDIA:game/Shots/hall.png\nMEDIA:https://example.invalid/hall.png\nMEDIA:{path.parent}/../Shots/hall.png')
        self.drain()
        self.drain('child')
        self.assertEqual(self.feed.listing('main'), [])
        self.assertEqual(self.feed.listing('child'), [])

    def test_unsafe_missing_or_replaced_files_are_skipped(self):
        good = self.project / 'good.png'
        picture(good)
        link = self.project / 'link.png'
        link.symlink_to(good)
        folder = self.project.parent / 'alias'
        folder.symlink_to(self.project)
        fake = self.project / 'fake.png'
        fake.write_text('not a picture')
        late = self.project / 'late.png'
        picture(late, 'red')
        os.utime(late, (time.time() + 60, time.time() + 60))
        for path in (link, folder / 'good.png', fake, late, self.project / 'gone.png'):
            self.say(f'MEDIA:{path}')
        self.drain()
        self.assertEqual(self.feed.listing('main'), [])
        self.say(f'MEDIA:{good}')
        self.drain()
        self.assertEqual(self.titles(), ['Good'])

    def test_a_file_posted_again_after_a_change_is_the_next_version(self):
        path = self.project / 'harbour.png'
        for color in ('navy', 'red'):
            picture(path, color)
            self.say(f'MEDIA:{path}')
            self.drain()
        self.assertEqual([x['version'] for x in self.feed.listing('main')], [2, 1])
        self.assertEqual(self.feed.review('main')['total'], 1)

    def test_recovered_older_work_never_sits_above_newer_work(self):
        now = int(time.time())
        voice = self.feed.inbox('main') / 'cue.wav'
        tone(voice)
        self.feed.publish('main', voice.name, 'Newest')
        for days, name, color in ((3, 'old.png', 'red'), (1, 'recent.png', 'green')):
            path = self.project / name
            picture(path, color)
            stamp = now - days * 86400
            os.utime(path, (stamp - 5, stamp - 5))
            self.say(f'MEDIA:{path}', when=stamp)
        self.drain()
        self.assertEqual(self.titles(), ['Newest', 'Recent', 'Old'])

    def test_long_histories_resume_and_finish(self):
        for n in range(30):
            path = self.project / f'view-{n}.png'
            picture(path, (n * 8, 30, 90))
            self.say(f'MEDIA:{path}')
        self.assertTrue(self.feed.sync('main')['more'])
        self.feed = feed.Feed(self.home)
        self.drain()
        self.assertEqual(self.feed.review('main')['total'], 30)

    def test_live_posts_are_kept_even_when_the_pane_is_closed(self):
        path = self.project / 'dock.png'
        raw = picture(path)
        self.say(f'First look.\nMEDIA:{path}')
        self.feed.observe('terminal', 'done', 'main')
        picture(path, 'red')
        first, = self.feed.listing('main')
        self.assertEqual(self.feed.media('main', first['id'])[1], raw)
        self.feed.observe('turn_end', None, 'main', reply=f'MEDIA:{path}')
        self.assertEqual(len(self.feed.listing('main')), 2)
        self.feed.observe('turn_end', None, 'child', reply=f'MEDIA:{path}')
        self.assertEqual(len(self.feed.listing('main')), 2)

    def test_catch_up_never_hides_a_posted_image(self):
        for n in range(2):
            path = self.project / f'light{"ab"[n]}.png'
            picture(path, 'navy', 98 - n)
            path.write_bytes(path.read_bytes() + bytes(n))
            self.say(f'MEDIA:{path}')
        self.drain()
        review = self.feed.review('main', highlights=True)
        self.assertEqual((review['total'], review['similar']), (2, 0))


class Storage(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.home = Path(tmp.name).resolve()
        self.feed = feed.Feed(self.home)
        self.feed.identify('main')

    def share(self, raw, title='Tour'):
        (self.feed.inbox('main') / 'tour.mp4').write_bytes(raw)
        return self.feed.publish('main', 'tour.mp4', title)

    def test_large_clips_live_beside_the_database(self):
        raw = CLIP + os.urandom(20 * 1024**2)
        item = self.share(raw)
        self.assertLess((self.home / 'dailies' / 'feed.sqlite').stat().st_size, 1024**2)
        mime, part, size = self.feed.chunk('main', item['id'], 5, 3 * 1024**2)
        self.assertEqual((mime, size, part), ('video/mp4', len(raw), raw[5:5 + 3 * 1024**2]))
        self.assertIsNone(self.feed.chunk('other', item['id'], 0))
        found = Path(self.feed.resolve('main', item['id'])['path'])
        self.assertEqual(found.read_bytes(), raw)
        stored, = (self.home / 'dailies' / 'media').iterdir()
        self.assertEqual(stored.stat().st_mode & 0o077, 0)
        self.assertEqual(list((self.home / 'dailies' / 'staging').iterdir()), [])

    def test_limits_match_what_was_agreed(self):
        self.assertEqual(feed.MAX_FILE, 200 * 1024**2)
        self.assertEqual(feed.MAX_TOTAL, 10 * 1024**3)
        with patch.object(feed, 'MAX_FILE', 100), self.assertRaises(ValueError):
            self.share(CLIP + bytes(100))

    def test_full_store_says_so_and_keeps_existing_work(self):
        first = self.share(CLIP)
        with patch.object(feed, 'MAX_TOTAL', len(CLIP) + 10):
            with self.assertRaises(feed.StorageFull):
                self.share(CLIP + b'x', 'Next')
            self.assertTrue(self.feed.status()['full'])
        self.assertEqual(self.feed.status(), {})
        usage = shutil.disk_usage(self.home)
        with patch.object(feed.shutil, 'disk_usage', return_value=usage._replace(free=1024)):
            self.assertTrue(self.feed.status()['full'])
            with self.assertRaises(feed.StorageFull):
                self.share(CLIP + b'y', 'Next')
        self.assertEqual([x['id'] for x in self.feed.listing('main')], [first['id']])
        self.assertEqual(list((self.home / 'dailies' / 'staging').iterdir()), [])

    def test_previews_saved_by_earlier_versions_still_open(self):
        item = self.share(CLIP)
        with self.feed.db() as db:
            db.execute('UPDATE shots SET data=?', (CLIP,))
            db.execute('DELETE FROM files')
        shutil.rmtree(self.home / 'dailies' / 'media')
        restored = feed.Feed(self.home)
        self.assertEqual(restored.media('main', item['id']), ('video/mp4', CLIP))
        self.assertEqual(restored.chunk('main', item['id'], 4, 8), ('video/mp4', CLIP[4:12], len(CLIP)))
        self.assertEqual(restored.review('main')['items'][0]['size'], len(CLIP))
        self.assertEqual(Path(restored.resolve('main', item['id'])['path']).read_bytes(), CLIP)

    @unittest.skipUnless(shutil.which('ffmpeg'), 'needs ffmpeg')
    def test_a_clip_has_a_still_for_its_owner_only(self):
        path = self.feed.inbox('main') / 'pan.mp4'
        subprocess.run(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=320x180:d=1',
                        '-pix_fmt', 'yuv420p', str(path)], check=True)
        item = self.feed.publish('main', path.name, 'Pan')
        still = self.feed.poster('main', item['id'])
        self.assertTrue(still.startswith(b'\xff\xd8\xff'))
        self.assertEqual(self.feed.poster('main', item['id']), still)
        self.assertIsNone(self.feed.poster('other', item['id']))
        broken = self.share(CLIP, 'Broken')
        self.assertIsNone(self.feed.poster('main', broken['id']))


if __name__ == '__main__':
    unittest.main()
