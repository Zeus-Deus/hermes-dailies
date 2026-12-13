import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from feed import Feed
from test_review import picture
from test_feed import tone


class Followups(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.feed = Feed(tmp.name)
        self.feed.identify('solo',model='studio')
        self.feed.identify('helper','solo','artist','studio')
        self.raw = picture(Path(tmp.name)/'sample.png')

    def test_receive_chunks_are_ordered_and_bound_to_the_original_chat(self):
        def upload(sid, offset, part, final=False):
            return self.feed.receive(sid,'a'*32,offset,part,final,'Arcade','.png','b'*32)
        self.assertEqual(upload('solo',0,self.raw[:15]),{'offset':15})
        self.assertEqual(self.feed.listing('solo'),[])
        with self.assertRaises(ValueError):upload('other',15,self.raw[15:],True)
        with self.assertRaises(ValueError):upload('solo',5,self.raw[15:],True)
        key=upload('solo',15,self.raw[15:],True)['id']
        self.assertEqual(self.feed.chunk('solo',key,0)[1],self.raw)
        with self.assertRaises(ValueError):upload('solo',15,self.raw[15:],True)

    def test_import_only_bytes_deduplicates_and_is_not_live(self):
        item = self.feed.import_media('solo','Arcade','.png',self.raw)
        self.assertEqual(self.feed.import_media('solo','Another','.png',self.raw)['id'],item['id'])
        row = self.feed.review('solo')['items'][0]
        self.assertEqual(row['origin'],'history')
        self.assertEqual(row['agent'],'Earlier work')
        self.assertFalse(row['model'])
        self.assertEqual(self.feed.chunk('solo',item['id'],0)[1],self.raw)
        self.assertIsNone(self.feed.chunk('elsewhere',item['id'],0))
        self.assertNotIn('subagent_id',self.feed.resolve('solo',item['id']))

    def test_import_rejects_bad_inputs(self):
        for title,ext,raw in [('folder/file','.png',self.raw),('File','.svg',self.raw),('File','.jpg',self.raw),('File','.png',b'wrong'),('File','.png',b'\x89PNG\r\n\x1a\nwrong'),('File','.png',bytes(17*1024*1024))]:
            with self.assertRaises(ValueError):
                self.feed.import_media('solo',title,ext,raw)
        self.assertFalse(self.feed.listing('solo'))

    def test_revision_targets_saved_stack_once_with_parent_attribution(self):
        first=self.feed.import_media('solo','Arcade','.png',self.raw)
        folder=self.feed.inbox('solo')
        picture(folder/'revision.png','teal')
        def revise(_):
            return self.feed.publish('solo','revision.png','Arcade','Less glare',revises=first['id'][:10])
        with ThreadPoolExecutor(4) as pool:
            outcomes=list(pool.map(revise,range(4)))
        self.assertEqual(len({o['id'] for o in outcomes}),1)
        review=self.feed.review('solo')
        self.assertEqual(review['total'],1)
        self.assertEqual(review['items'][0]['version'],2)
        self.assertEqual(review['items'][0]['agent'],'Main agent')
        self.assertEqual(review['items'][0]['before_id'],first['id'])
        self.assertEqual(review['items'][0]['caption'],'Less glare')
        picture(folder/'revision.png','red')
        with self.assertRaises(ValueError):revise(1)
        self.assertEqual(Path(self.feed.resolve('solo',first['id'])['path']).read_bytes(),self.raw)

    def test_unrelated_or_wrong_kind_cannot_be_a_revision(self):
        first=self.feed.import_media('solo','Arcade','.png',self.raw)
        for sid in ('helper','other'):
            picture(self.feed.inbox(sid)/'render.png','red')
            with self.assertRaises(ValueError):
                self.feed.publish(sid,'render.png','Edit',revises=first['id'])
        tone(self.feed.inbox('solo')/'track.wav')
        with self.assertRaises(ValueError):
            self.feed.publish('solo','track.wav','Edit',revises=first['id'])

    def test_two_different_images_with_same_import_label_are_not_versions(self):
        self.feed.import_media('solo','Scene','.png',self.raw)
        other=picture(self.feed.inbox('solo')/'test.png','purple')
        self.feed.import_media('solo','Scene','.png',other)
        self.assertEqual(len(self.feed.review('solo')['items']),2)
