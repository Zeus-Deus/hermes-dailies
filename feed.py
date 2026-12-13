"""Local, profile-scoped snapshots. Nothing in this module contacts a model."""

from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path
import secrets
import sqlite3
import stat
import time

MAX_FILE = 16 * 1024**2
MAX_TOTAL = 512 * 1024**2
TYPES = {
    '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
    '.webp': 'image/webp', '.mp4': 'video/mp4', '.webm': 'video/webm',
    '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg',
}


def clean(text, limit):
    return ' '.join(str(text or '').split())[:limit]


def fingerprint(text):
    if not isinstance(text, str) or not text or len(text) > 1024:
        raise ValueError('Missing session identity')
    return hashlib.sha256(text.encode()).hexdigest()


def read_media(directory, name):
    # Only flat exports. Refuse links, pipes and partially overwritten files.
    if not isinstance(name, str) or not name or Path(name).name != name or '\\' in name:
        raise ValueError('Use a filename in the preview folder')
    suffix = Path(name).suffix.lower()
    if suffix not in TYPES:
        raise ValueError('Unsupported media type')
    folder = os.open(directory, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=folder)
    finally:
        os.close(folder)
    try:
        before = os.fstat(fd)
        if not stat.S_ISREG(before.st_mode) or before.st_nlink != 1 or before.st_uid != os.getuid():
            raise ValueError('A regular, owned file is required')
        if not 0 < before.st_size <= MAX_FILE:
            raise ValueError('Use a preview of at most 16 MiB')
        with os.fdopen(fd, 'rb', closefd=False) as stream:
            raw = stream.read(before.st_size + 1)
        if len(raw) != before.st_size or before.st_ctime_ns != os.fstat(fd).st_ctime_ns:
            raise ValueError('Export still changing; retry when complete')
    finally:
        os.close(fd)
    matches = {
        'image/jpeg': raw.startswith(b'\xff\xd8\xff'),
        'image/png': raw.startswith(b'\x89PNG\r\n\x1a\n'),
        'image/webp': raw.startswith(b'RIFF') and raw[8:12] == b'WEBP',
        'audio/wav': raw.startswith(b'RIFF') and raw[8:12] == b'WAVE',
        'audio/ogg': raw.startswith(b'OggS'),
        'audio/mpeg': raw.startswith((b'ID3', b'\xff\xfb', b'\xff\xf3', b'\xff\xf2')),
        'video/mp4': raw[4:8] == b'ftyp',
        'video/webm': raw.startswith(b'\x1aE\xdf\xa3') and b'webm' in raw[:128],
    }
    if not matches[TYPES[suffix]]:
        raise ValueError('Media signature does not match the extension')
    return TYPES[suffix], raw


class Feed:
    def __init__(self, home):
        self.home = Path(home).resolve()
        self.root = self.home / 'dailies'
        self.root.mkdir(mode=0o700, exist_ok=True)
        if self.root.is_symlink() or self.root.stat().st_mode & 0o077:
            raise ValueError('Dailies needs a private directory')
        with self.db() as db:
            db.executescript('''
                CREATE TABLE IF NOT EXISTS agents (
                    sid TEXT PRIMARY KEY, parent TEXT, agent TEXT, model TEXT);
                CREATE TABLE IF NOT EXISTS shots (
                    seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE, owner TEXT,
                    series TEXT, version INTEGER, agent TEXT, model TEXT,
                    title TEXT, caption TEXT, mime TEXT, created INTEGER,
                    digest TEXT, data BLOB, UNIQUE(owner, series, version));
                CREATE INDEX IF NOT EXISTS by_owner ON shots(owner, seq);
                CREATE INDEX IF NOT EXISTS by_content ON shots(owner, digest);
            ''')

    @contextmanager
    def db(self):
        db = sqlite3.connect(self.root / 'feed.sqlite', timeout=2)
        db.row_factory = sqlite3.Row
        try:
            with db:
                yield db
        finally:
            db.close()

    def inbox(self, sid):
        folder = self.root / ('in-' + fingerprint(sid))
        folder.mkdir(mode=0o700, exist_ok=True)
        if folder.is_symlink():
            raise ValueError('Invalid inbox')
        return folder

    def identify(self, sid, parent='', agent='', model=''):
        key = fingerprint(sid)
        parent = fingerprint(parent) if parent and parent != sid else ''
        with self.db() as db:
            db.execute('BEGIN IMMEDIATE')
            previous = db.execute('SELECT * FROM agents WHERE sid=?', (key,)).fetchone()
            if previous:
                if parent and previous['parent'] and previous['parent'] != parent:
                    raise ValueError('Conflicting parent')
                parent = parent or previous['parent']
                agent = agent or previous['agent']
                model = model or previous['model']
            db.execute('INSERT OR REPLACE INTO agents VALUES (?,?,?,?)',
                       (key, parent, clean(agent, 56), clean(model, 72)))

    def _identity(self, db, sid):
        key = fingerprint(sid)
        seen = set()
        agent = model = ''
        while key not in seen and len(seen) < 32:
            row = db.execute('SELECT * FROM agents WHERE sid=?', (key,)).fetchone()
            if not seen and row:
                agent, model = row['agent'], row['model']
            if not row or not row['parent']:
                return key, agent or ('Subagent' if seen else 'Main agent'), model
            seen.add(key)
            key = row['parent']
        raise ValueError('Invalid session lineage')

    def publish(self, sid, name, title, caption=''):
        return self._record(sid, title, caption, *read_media(self.inbox(sid), name))

    def _record(self, sid, title, caption, mime, raw):
        title = clean(title, 80)
        if not title:
            raise ValueError('Give this preview a short title')
        digest = hashlib.sha256(raw).hexdigest()
        series = fingerprint(json.dumps([fingerprint(sid), title.casefold(), mime.split('/')[0]]))
        with self.db() as db:
            db.execute('BEGIN IMMEDIATE')
            owner, agent, model = self._identity(db, sid)
            last = db.execute('SELECT version,digest,id FROM shots WHERE owner=? AND series=? '
                              'ORDER BY version DESC LIMIT 1', (owner, series)).fetchone()
            if last and last['digest'] == digest:
                return {'id': last['id'], 'version': last['version']}
            # A handoff is not a new preview. A deliberate return to an earlier
            # version of an existing series, on the other hand, is a change.
            if not last:
                duplicate = db.execute('SELECT id,version FROM shots WHERE owner=? AND digest=? '
                                       'ORDER BY seq DESC LIMIT 1', (owner, digest)).fetchone()
                if duplicate:
                    return dict(duplicate)
            used = db.execute('SELECT coalesce(sum(length(data)),0) FROM shots').fetchone()[0]
            if used + len(raw) > MAX_TOTAL:
                raise ValueError('Dailies storage full; archive the feed before adding more')
            version = last['version'] + 1 if last else 1
            key = secrets.token_hex(12)
            db.execute('INSERT INTO shots VALUES(NULL,?,?,?,?,?,?,?,?,?,?,?,?)', (
                key, owner, series, version, agent, model, title, clean(caption, 240), mime,
                int(time.time()), digest, raw))
            return {'id': key, 'version': version}

    def listing(self, sid, before=0):
        with self.db() as db:
            return [dict(row) for row in db.execute('''
                SELECT seq,id,series,version,agent,model,title,caption,mime,created
                FROM shots WHERE owner=? AND (?=0 OR seq<?) ORDER BY seq DESC LIMIT 60
            ''', (fingerprint(sid), before, before))]

    def media(self, sid, key):
        with self.db() as db:
            row = db.execute('SELECT mime,data FROM shots WHERE owner=? AND id=?',
                             (fingerprint(sid), key)).fetchone()
            return tuple(row) if row else None

    def resolve(self, sid, key):
        item = self.media(sid, key)
        if not item:
            raise ValueError('No matching preview in this chat')
        mime, raw = item
        suffix = next(k for k, v in TYPES.items() if v == mime)
        path = self.inbox(sid) / (secrets.token_hex(12) + suffix)
        with path.open('xb') as f:
            f.write(raw)
        return {'path': str(path), 'mime': mime}

    def observe(self, tool, result, sid):
        # Do not parse transcripts, arbitrary MEDIA lines, tool arguments or URLs.
        spec = {'image_generate': ('cache/generated/images', 'image', 'Image'),
                'text_to_speech': ('cache/audio', 'file_path', 'Voice')}.get(tool)
        if not spec or not sid:
            return
        if isinstance(result, str):
            if len(result) > 32768:
                return
            try:
                result = json.loads(result)
            except json.JSONDecodeError:
                return
        if not isinstance(result, dict) or result.get('success') is not True:
            return
        folder, field, label = spec
        value = result.get(field)
        if not isinstance(value, str) or not value:
            return
        path = Path(value)
        allowed = self.home / folder
        if path.parent != allowed or allowed.resolve() != allowed:
            return
        mime, raw = read_media(allowed, path.name)
        if mime.split('/')[0] != ('image' if label == 'Image' else 'audio'):
            return
        # An automatic generation has no reliable logical title. Never combine unrelated renders.
        title = label + ' · ' + hashlib.sha256(raw).hexdigest()[:8]
        return self._record(sid, title, '', mime, raw)
