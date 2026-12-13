import json
from pathlib import Path
import tempfile
import unittest
from PIL import Image, ImageDraw

import feed
from test_feed import tone


def picture(path, color='navy', quality=95):
    im = Image.new('RGB', (240, 150), color)
    ImageDraw.Draw(im).ellipse((34, 24, 178, 122), fill='gold')
    im.save(path, quality=quality)
    return path.read_bytes()


class ReviewTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.home = Path(tmp.name)
        self.store = feed.Feed(self.home)
        self.store.identify('solo', model='studio')
        self.store.identify('artist', 'solo', 'lighting', 'studio')

    def test_solo_and_child_render_folder_isolation(self):
        self.assertTrue(hasattr(self.store, 'drop'), 'Renderers need a private export folder')
        for sid in ('solo', 'artist'):
            folder = self.store.drop(sid)
            picture(folder / 'Pier_v01.jpg', 'navy' if sid == 'solo' else 'red')
            (folder / 'invalid.png').write_text('not a picture')
            (folder / 'wrong.jpg').symlink_to(folder / 'Pier_v01.jpg')
            (folder / 'unrelated.txt').write_text('ignore')
            self.store.observe('terminal', 'completed', sid)
            self.store.observe('terminal', 'completed', sid)
        rows = self.store.listing('solo')
        self.assertEqual(len(rows), 2)
        self.assertEqual({r['agent'] for r in rows}, {'Main agent', 'lighting'})
        self.assertEqual({r['title'] for r in rows}, {'Pier'})
        self.assertEqual(self.store.listing('artist'), [])
        picture(self.store.drop('artist') / 'Pier_v02.png', 'green')
        self.store.observe('execute_code', {}, 'artist')
        self.assertEqual(self.store.listing('solo')[0]['version'], 2)
        feed.Feed(self.home).observe('terminal', '', 'artist')
        self.assertEqual(len(self.store.listing('solo')), 3)

    def test_newest_per_series_across_long_history(self):
        self.assertTrue(hasattr(self.store, 'review'), 'Need a bounded recap, not raw messages')
        p = self.store.inbox('solo') / 'cue.wav'
        tone(p, 1)
        first = self.store.publish('solo', p.name, 'Intro')
        for n in range(2, 70):
            tone(p, n)
            self.store.publish('solo', p.name, 'Loop')
        review = self.store.review('solo')
        self.assertEqual(review['total'], 2)
        self.assertEqual(review['revisions'], 69)
        self.assertEqual(review['items'][0]['version'], 68)
        self.assertEqual(review['items'][1]['id'], first['id'])
        self.assertEqual(self.store.review('solo', since=review['head'])['total'], 0)
        self.assertEqual(self.store.review('another')['total'], 0)
        self.assertEqual(self.store.review('solo', saved=[first['id']])['items'][0]['version'], 1)
        self.assertEqual(self.store.review('another', saved=[first['id']])['items'], [])

    def test_highlights_collapse_similar_auto_images_not_changes(self):
        self.assertTrue(hasattr(self.store, 'review'))
        root = self.home / 'cache' / 'generated' / 'images'
        root.mkdir(parents=True)
        for i, color in enumerate(('navy','navy','red')):
            p = root / f'work-{i}.jpg'
            picture(p, color, 98-i*5)
            self.store.observe('image_generate', json.dumps({'success':True, 'image':str(p)}), 'solo')
        self.assertEqual(len(self.store.listing('solo')), 3)
        self.assertEqual(self.store.review('solo', highlights=True)['total'], 2)
        self.assertEqual(self.store.review('solo')['total'], 3)

    def test_a_render_batch_is_one_highlight_but_every_asset_is_available(self):
        folder = self.store.drop('solo')
        for index in range(13):
            tone(folder / f'Chime_{index}.wav', index)
        self.store.observe('custom_renderer', {'ok': True}, 'solo')
        self.assertEqual(self.store.review('solo')['total'], 13)
        review = self.store.review('solo', highlights=True)
        self.assertEqual(review['total'], 1)
        self.assertEqual(len(review['items'][0]['related']), 12)
        self.assertNotIn('data', review['items'][0]['related'][0])

    def test_images_with_false_headers_never_become_highlights(self):
        path = self.store.inbox('solo') / 'test.png'
        path.write_bytes(bytes.fromhex('89504e470d0a1a0a') + b'not a render')
        with self.assertRaises(ValueError):
            self.store.publish('solo', path.name, 'Invalid')

    def test_resolve_includes_the_exact_creator_not_a_display_name(self):
        self.store.identify('lighting-job', 'solo', 'sa-3-' + 'a' * 8, 'studio')
        path = self.store.inbox('lighting-job') / 'test.wav'
        tone(path, 3)
        item = self.store.publish('lighting-job', path.name, 'Theme')
        value = self.store.resolve('solo', item['id'][:10])
        self.assertEqual(value.get('subagent_id'), 'sa-3-' + 'a' * 8)
        self.assertEqual(value['version'], 1)
        self.assertEqual(value['title'], 'Theme')
        self.assertEqual(value['model'], 'studio')
        self.assertNotIn('subagent_id', self.store.resolve('lighting-job', item['id']))
        for source in ['solo','artist']:
            path = self.store.inbox(source) / 'other.wav'
            tone(path, 7 if source=='solo' else 8)
            item = self.store.publish(source, path.name, 'sa-3-' + 'a' * 8)
            self.assertNotIn('subagent_id', self.store.resolve('solo', item['id']))
        with self.assertRaises(ValueError):
            self.store.resolve('elsewhere', item['id'])

    def test_sent_reference_gives_parent_verified_routing_without_reading_media(self):
        self.store.identify('child', 'solo', 'sa-2-' + 'b' * 8, 'studio')
        path = self.store.inbox('child') / 'test.wav'
        tone(path)
        item = self.store.publish('child', path.name, 'Do not trust me')
        text = 'Dailies · audio v1 at 2s · #' + item['id'][:10] + '\nChange the ending'
        self.assertTrue(hasattr(self.store, 'guidance'))
        hint = self.store.guidance('solo', text)
        self.assertIn('sa-2-' + 'b' * 8, hint)
        self.assertIn('steer', hint)
        self.assertIn('list', hint)
        self.assertNotIn('Do not trust me', hint)
        self.assertNotIn('sa-2-' + 'b' * 8, self.store.guidance('other', text))
        self.assertNotIn('steer', self.store.guidance('child', text))
        self.assertEqual(self.store.guidance('solo', 'Just say hello'), '')
        self.assertEqual(list(self.store.inbox('solo').iterdir()), [])

    def test_catch_up_prefers_changes_to_saved_work_not_an_unrelated_new_export(self):
        path = self.store.inbox('solo') / 'test.wav'
        tone(path, 1)
        first = self.store.publish('solo', path.name, 'Theme')
        seen = self.store.head('solo')
        tone(path, 2)
        self.store.publish('solo', path.name, 'Theme')
        tone(path, 3)
        self.store.publish('solo', path.name, 'Other')
        self.assertIn('priorities', __import__('inspect').signature(self.store.review).parameters)
        page = self.store.review('solo', since=seen, highlights=True, priorities=[first['id']])
        self.assertEqual([x['title'] for x in page['items']], ['Theme', 'Other'])
        self.assertEqual(self.store.review('solo')['items'][0]['title'], 'Other')
        self.assertEqual(self.store.review('solo', highlights=True, priorities=['unknown'])['items'][0]['title'], 'Other')

    def test_scoped_short_reference(self):
        p = self.store.inbox('artist') / 'image.png'
        original = picture(p)
        item = self.store.publish('artist', p.name, 'Scene')
        key = item['id'][:10]
        for sid in ['solo','artist']:
            resolved = self.store.resolve(sid,key)
            self.assertEqual(Path(resolved['path']).read_bytes(),original)
        for sid in ['other','sibling']:
            with self.assertRaises(ValueError):
                self.store.resolve(sid,key)
        with self.assertRaises(ValueError):
            self.store.resolve('solo','%')

    def test_video_cache_and_audio_parts(self):
        root = self.home / 'cache' / 'generated' / 'videos'
        root.mkdir(parents=True)
        video = root / 'scene.webm'
        video.write_bytes(bytes.fromhex('1a45dfa3') + b'webm' + bytes(10))
        self.store.observe('video_generate', {'success': True, 'video': str(video)}, 'solo')
        sound = self.home / 'cache' / 'audio'
        sound.mkdir()
        sounds = [sound / 'a.wav', sound / 'b.wav']
        for n, path in enumerate(sounds):
            tone(path, n)
        self.store.observe('text_to_speech', {'success': True, 'file_paths': list(map(str, sounds))}, 'solo')
        self.assertEqual(len(self.store.listing('solo')), 3)

    def test_paged_recaps_are_frozen(self):
        self.assertTrue(hasattr(self.store, 'review'))
        path = self.store.inbox('solo') / 'cue.wav'
        for n in range(28):
            tone(path, n)
            self.store.publish('solo', path.name, str(n))
        page = self.store.review('solo')
        self.assertEqual(len(page['items']), 24)
        tone(path, 98)
        self.store.publish('solo', path.name, '1')
        older = self.store.review('solo', through=page['head'], offset=24)
        self.assertEqual([x['title'] for x in older['items']], ['3','2','1','0'])
        self.assertEqual(older['items'][2]['version'], 1)

    def test_safe_media_chunks(self):
        self.assertTrue(hasattr(self.store,'chunk'))
        p = self.store.inbox('solo') / 'scene.wav'
        raw = tone(p)
        item = self.store.publish('solo',p.name,'Scene')
        self.assertEqual(self.store.chunk('solo',item['id'],5,17)[1],raw[5:22])
        self.assertIsNone(self.store.chunk('another',item['id'],0,5))
        with self.assertRaises(ValueError):
            self.store.chunk('solo',item['id'],-1,5)